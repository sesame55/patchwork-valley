import * as T from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { loadModel } from './models';
import './riverFold.css';

const smooth = (a:number,b:number,x:number) => {
  const u = T.MathUtils.clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Fetched ahead once level 4 is won, so the film is ready when the basket is followed.
const fixed = new WeakSet<GLTF>();
const loadRiver = () => loadModel('models/river_fold.glb').then(model=>{
  if(model&&!fixed.has(model)){
    fixed.add(model);
    clearWall(model.scene);
  }
  return model;
});
// The basket of the ferry level, which is the one that is followed (H01 §18.60).
const loadBasket = () => loadModel('models/ferry_props.glb');
export const warmRiver = () => (reduced() ? undefined : Promise.all([loadRiver(),loadBasket()]));

/** From the middle of the round wall (its cloth ends at 1.48): the rail, and the lanterns that hung from it. */
const RAIL = 1.95, RAIL_WAS = 1.395, RAIL_UP = 1.42;
const LANTERN = 1.62, LANTERN_WAS = 1.26;
const LANTERNS = [.1,.3,.5,.7,.9];
/** The lining's eaves end here, where the round wall begins. */
const EAVES = -.03;

/**
 * The model has the rail, its lanterns and the end of the eaves inside the round wall (the player marked
 * it, H01 §18.59). Moved clear here, once; the file stays as it is. Only what is told by both its material
 * and its place moves, so a mended model is left alone.
 */
export function clearWall(world: T.Object3D) {
  const v=new T.Vector3();
  let metal: T.Material|undefined;
  world.getObjectByName('fixed')?.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const m=o.material as T.MeshStandardMaterial, at=o.geometry.getAttribute('position');
    const brass=m.metalness>.5, lit=m.emissive.r>.5, wood=m.color.r<.2&&m.color.g<.05&&m.color.b<.05;
    if(!brass&&!lit&&!wood&&!m.map)return;
    let moved=false;
    for(let i=0;i<at.count;i++){
      v.fromBufferAttribute(at,i);
      const r=Math.hypot(v.x,v.z), u=Math.atan2(v.x,v.z)/Math.PI;
      if(wood&&v.x>EAVES&&v.y>2.37&&v.y<2.6&&v.z<-.95&&v.z>-2.22){
        v.x+=EAVES-1.1;
      }else if(!brass&&!lit&&v.x>-.1&&v.y>2.26&&v.y<2.52&&v.z<-2.1&&v.z>-2.27){
        // The two tassels of the end that is gone: tucked into the eaves.
        v.set(-.2,2.48,-2);
      }else if((brass||lit||wood)&&v.x>-.03&&r<1.5){
        const up=v.y-3.2*(1-u);
        if(brass&&r>1.3&&Math.abs(up-RAIL_UP)<.14){
          const k=(r+RAIL-RAIL_WAS)/r;
          v.x*=k;v.z*=k;
        }else{
          const near=LANTERNS.find(l=>Math.abs(l-u)<.06&&Math.abs(v.y-3.2*(1-l)-1.1)<.35);
          if(near===undefined||r>1.4)continue;
          v.x+=(LANTERN-LANTERN_WAS)*Math.sin(Math.PI*near);
          v.z+=(LANTERN-LANTERN_WAS)*Math.cos(Math.PI*near);
          if(brass)metal=m;
        }
      }else continue;
      at.setXYZ(i,v.x,v.y,v.z);
      moved=true;
    }
    if(!moved)return;
    at.needsUpdate=true;
    o.geometry.computeBoundingSphere();
    o.geometry.computeBoundingBox();
  });
  if(!metal)return;
  // A bar from the wall over each lantern to the rail, which used to hang in the air.
  const bar=new T.BoxGeometry(.035,.035,RAIL+.1-1.45);
  for(const l of [...LANTERNS,.99]){
    const b=new T.Mesh(bar,metal);
    const a=Math.PI*l;
    b.position.set(Math.sin(a)*(RAIL+.1+1.45)/2,3.2*(1-l)+RAIL_UP+.045,Math.cos(a)*(RAIL+.1+1.45)/2);
    b.rotation.y=a;
    world.add(b);
  }
}

/** The film carries the very basket that waits on 05's bank: it takes the place of the film's own, under its ring. */
export function sameBasket(world: T.Object3D, props: T.Object3D|undefined) {
  const parcel=world.getObjectByName('parcel'), basket=props?.getObjectByName('ferry_basket');
  if(!parcel||!basket||parcel.getObjectByName('ferry_basket'))return;
  for(const o of parcel.children){
    if(new T.Box3().setFromObject(o).min.y-parcel.getWorldPosition(new T.Vector3()).y>.45)o.position.y-=.03;
    else o.visible=false;
  }
  const b=basket.clone();
  b.visible=true;
  b.position.set(0,0,.03);
  b.rotation.set(0,0,0);
  b.scale.setScalar(1.15);
  parcel.add(b);
}

/** Length of the full film, and when the cloth starts to cover it (H01 §18.35). */
export const FILM = 6.6;
const COVER = 6.1;
/** How long the film may take to arrive before the trip goes on without it; asked for by hand, longer. */
const WAIT = 8000, WAIT_REPLAY = 30000;
/** Walking: a beat to watch the basket go first, quicker over the edge, slowing onto the dock. */
const START = .35, STOP = 5.55, FROM = -.178, TO = 1.246;

/** Where the walker is along the path: 0–1 on the steps, below 0 on the landing, above 1 on the dock. */
export function walked(t:number) {
  const x = T.MathUtils.clamp((t-START)/(STOP-START),0,1);
  const r = .14;
  const even = (x<r ? x*x/(2*r) : x>1-r ? 1-r-(1-x)**2/(2*r) : x-r/2)/(1-r);
  return FROM+(TO-FROM)*(.7*even+.3*smooth(0,1,x));
}
/** The basket leads, pulls ahead near the end and waits on the dock beside the walker. */
export const basketAt = (t:number) => T.MathUtils.clamp(walked(t)+.132+.12*smooth(3.5,4.9,t),0,1.35);
/** Going over the quilt's edge: 0, up to 1 halfway round, back to 0. */
export const turning = (t:number) => smooth(1.9,2.9,t)*(1-smooth(3.05,4.2,t));

const track = (u:number, r:number) => {
  const a = Math.PI*T.MathUtils.clamp(u,0,1);
  return new T.Vector3(r*Math.sin(a)+Math.min(u,1-u,0)*6.91,3.2*(1-T.MathUtils.clamp(u,0,1)),r*Math.cos(a));
};

/** A dome shaded from the horizon up, and stitched stars that come out on the lining side. */
function makeSky(horizon: T.Color, top: T.Color) {
  const dome = new T.Mesh(new T.SphereGeometry(40,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{horizon:{value:horizon},top:{value:top}},
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 horizon;uniform vec3 top;varying vec3 p;void main(){gl_FragColor=vec4(mix(horizon,top,smoothstep(0.,.62,normalize(p).y)),1.);\n#include <colorspace_fragment>\n}',
  }));
  dome.renderOrder=-2;
  const count=260;
  const stars = new T.InstancedMesh(new T.PlaneGeometry(.5,.07),new T.MeshBasicMaterial({
    color:0xffe3a8,transparent:true,fog:false,depthWrite:false,
  }),count*2);
  const at = new T.Object3D();
  for(let i=0;i<count;i++){
    // Evenly scattered without a random seed; some below eye level, since the camera looks down past the water's edge.
    const around=Math.PI*2*((i*.7548777)%1), up=-.4+1.1*((i*.5698403)%1);
    const size=.6+.7*((i*.618034)%1);
    at.position.set(Math.cos(up)*Math.cos(around),Math.sin(up),Math.cos(up)*Math.sin(around)).multiplyScalar(34);
    for(const k of [0,1]){
      at.lookAt(0,0,0);
      at.rotateZ(i+k*Math.PI/2);
      at.scale.setScalar(size);
      at.updateMatrix();
      stars.setMatrixAt(i*2+k,at.matrix);
    }
  }
  stars.renderOrder=-1;
  stars.frustumCulled=false;
  return {dome,stars};
}

// The landing, twenty treads and dock share one continuous path around the quilt edge.
export function riverScene(model: GLTF, hero: GLTF, canvas: HTMLCanvasElement) {
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  renderer.shadowMap.enabled=true;
  const camera = new T.PerspectiveCamera(39,16/9,.1,60);
  const world = model.scene;
  const parcel = world.getObjectByName('parcel')!;
  const raft = world.getObjectByName('landing_raft')!;
  const water = world.getObjectByName('tide')!;
  const actor = new T.Group();
  const worker = hero.scene.clone();
  actor.add(worker);
  for(const o of [world,actor]) o.traverse(m=>{m.castShadow=m.receiveShadow=true});
  water.traverse(m=>{m.castShadow=false});
  const mixer = new T.AnimationMixer(worker);
  const clip = (name:string) => {
    const found=hero.animations.find(a=>a.name===name);
    return found && mixer.clipAction(found).play();
  };
  const walk=clip('walk'), idle=clip('idle');
  const shadow = new T.Mesh(new T.CircleGeometry(.23,24),new T.MeshBasicMaterial({
    color:0x371b19,transparent:true,opacity:.2,depthWrite:false,
  }));
  shadow.rotation.x=-Math.PI/2;
  scene.add(world,actor,shadow);
  const key = new T.DirectionalLight(0xffe6c5,2.1);
  key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-6.5,right:6.5,top:6.5,bottom:-6.5,near:1,far:24});
  key.shadow.normalBias=.03;
  key.shadow.bias=-.0004;
  const sky = new T.HemisphereLight(0xfff0da,0x927996,1.68);
  const glow = new T.PointLight(0xffbf62,2.2,3.4);
  // The lanterns along the eaves of the lining wall.
  const eaves = [-.9,-2.7].map(x=>{
    const l=new T.PointLight(0xffb257,0,4.2);
    l.position.set(x,1.75,-2.35);
    return l;
  });
  scene.add(key,sky,glow,...eaves);
  const sunset = [new T.Color(0xcb7d57),new T.Color(0x7d3f4a)], night = [new T.Color(0x1c3d57),new T.Color(0x0c1830)];
  const sun = new T.Color(0xffe6c5), moon = new T.Color(0xa9c4ff);
  const horizon = new T.Color(), top = new T.Color();
  const {dome,stars} = makeSky(horizon,top);
  scene.add(dome,stars);
  const fog = scene.fog = new T.Fog(horizon,6.5,13.5);
  // Sharp on a phone's 3x screen; `soften` goes back to fewer pixels where that is too slow (H01 §18.57).
  let most=2560;
  const render = (t:number) => {
    const width=canvas.clientWidth, height=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,most/width,most*.625/height);
    if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio)){
      renderer.setSize(width*ratio,height*ratio,false);
      camera.aspect=width/height;
    }
    const over=turning(t), dark=smooth(2.2,3.8,t);
    const u = walked(t);
    const a = Math.PI*T.MathUtils.clamp(u,0,1);
    const foot=track(u,2.2);
    const onSteps=u>0&&u<1;
    const step=u*20;
    const base=onSteps?3.2-.16*Math.ceil(step):foot.y;
    if(onSteps) foot.y=3.2-.16*(Math.floor(step)+smooth(.06,.76,step%1));
    actor.position.copy(foot);
    // On the dock: turn to the raft and the basket waiting beside it.
    actor.rotation.y=Math.PI/2+a-1.05*smooth(5.2,5.8,t);
    shadow.position.set(foot.x,base+.012,foot.z);
    const moving=smooth(START,START+.25,t)*(1-smooth(STOP-.25,STOP,t));
    // The stride follows the ground covered, so the feet keep up when the pace changes.
    if(walk){walk.time=(5.32*(u-FROM))%walk.getClip().duration;walk.setEffectiveWeight(idle?moving:1)}
    if(idle){idle.time=t%idle.getClip().duration;idle.setEffectiveWeight(1-moving)}
    mixer.update(0);

    // The basket rides the rail to its end, drops onto the dock and slides along it.
    const v=basketAt(t);
    const hop=T.MathUtils.clamp((v-1.01)/.15,0,1);
    parcel.position.copy(track(v,RAIL+.4*smooth(0,1,hop)));
    parcel.position.y+=.74-.72*hop*hop;
    parcel.rotation.y=Math.min(v,1)*Math.PI;
    parcel.rotation.z=.052*Math.sin(t*6)*(1-hop);
    glow.position.copy(parcel.position); glow.position.y+=.75;
    glow.intensity=2.2-.5*dark;
    for(const l of eaves) l.intensity=2*dark;
    raft.position.y=-.219+.037*Math.sin(t*3.3);
    raft.rotation.x=.038*Math.cos(t*2.5);
    water.position.y=.014*Math.sin(t*4);

    // The camera holds back on the front, swings over the edge with a tilt, and settles on the lining.
    const seen=walked(t-.16);
    const look=track(seen,1.91);
    look.y+=.49;
    const yaw=Math.PI*smooth(.1,.92,u);
    // A phone held upright: step back only part of the way, or the picture shrinks to a strip; the fog
    // steps back too, or it swallows the whole scene (H01 §18.57).
    const near=4.3+.9*Math.sin(Math.PI*Math.min(1,t/6))+1.24*smooth(4.7,6.2,t);
    const dist=near*T.MathUtils.clamp(1.45/camera.aspect,1,1.75);
    fog.near=6.5+dist-near;
    fog.far=13.5+dist-near;
    camera.position.copy(look).add(new T.Vector3(Math.sin(yaw)*dist,1.56+.5*over+1.08*smooth(4.4,6.2,t),Math.cos(yaw)*dist));
    camera.lookAt(look);
    camera.rotateZ(.3*over);
    camera.fov=39+7*over;
    camera.updateProjectionMatrix();
    key.position.set(4+Math.sin(yaw)*6,10,Math.cos(yaw)*6);
    key.color.copy(sun).lerp(moon,dark);
    key.intensity=2.3-1.2*dark;
    sky.intensity=1.5-.35*dark;
    horizon.copy(sunset[0]).lerp(night[0],dark);
    top.copy(sunset[1]).lerp(night[1],dark);
    stars.material.opacity=smooth(.4,1,dark);
    fog.color.copy(horizon);
    renderer.render(scene,camera);
  };
  return {render,soften(){most=1600},dispose(){
    for(const m of [shadow,dome,stars]){m.geometry.dispose();(m.material as T.Material).dispose()}
    stars.dispose();
    key.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }};
}

/**
 * The way from 04 to 05. `full` the first time, `short` (the cloth only) on a revisit, both ending under
 * the cloth while the page changes. `replay` is asked for by hand: always the whole film, also with
 * reduced motion, and it closes again over the same page (H01 §18.57). It can be paused and moved through
 * by hand, with the time on screen, so a picture of a fault says when it is (H01 §18.58).
 */
export function riverTrip(hero: GLTF|null, mode: 'full'|'short'|'replay', go:()=>void) {
  const replay=mode==='replay', short=mode==='short';
  if (!hero || (reduced() && !replay)) {go();return}
  let done=false, frame=0, timer=0;
  let film: ReturnType<typeof riverScene>|undefined;
  const root=document.createElement('div');
  root.className='river-trip';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-label','跟著布籃走到回線渡口');
  const canvas=document.createElement('canvas');
  // The loading screen's cloth: it covers the end and stays until the next page takes over.
  const cloth=document.createElement('div');
  cloth.className='river-cloth';
  const label=document.createElement('p');
  const skip=document.createElement('button');
  skip.textContent=replay?'關閉  Esc':'略過  Esc';
  label.textContent=short?'沿著布邊，往回線渡口':'正在鋪河階…';
  root.append(canvas,cloth,label,skip);
  let t=0, paused=false, moved=true;
  const bar=document.createElement('div'), hold=document.createElement('button');
  const slide=document.createElement('input'), clock=document.createElement('output');
  const pause=(on:boolean)=>{
    paused=on;
    hold.textContent=on?'▶ 繼續':'❚❚ 暫停';
    root.classList.toggle('paused',on);
  };
  const seek=(to:number)=>{
    t=T.MathUtils.clamp(to,0,COVER);
    moved=true;
    pause(true);
  };
  if(replay){
    root.classList.add('replay');
    bar.className='river-bar';
    bar.hidden=true;
    hold.type='button';
    Object.assign(slide,{type:'range',min:'0',max:String(COVER),step:'0.02',value:'0'});
    slide.setAttribute('aria-label','動畫時間');
    hold.addEventListener('click',()=>pause(!paused));
    slide.addEventListener('input',()=>seek(Number(slide.value)));
    bar.append(hold,slide,clock);
    root.append(bar);
    pause(false);
  }
  document.body.append(root);
  function finish(){
    if(done)return;
    done=true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown',key,true);
    if(replay){
      film?.dispose();
      root.remove();
    }
    // Left up on purpose: the station we came from must not flash before the page changes.
    else root.classList.add('covered');
    go();
  }
  function key(e:KeyboardEvent){
    e.stopImmediatePropagation();
    if(replay){
      // Tab and Enter work the buttons as usual.
      if(e.key==='Tab'||e.key==='Enter')return;
      e.preventDefault();
      if(e.key==='Escape')finish();
      else if(bar.hidden)return;
      else if(e.key===' '&&!e.repeat)pause(!paused);
      else if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(t+(e.key==='ArrowLeft'?-.04:.04));
      return;
    }
    e.preventDefault();
    if(!e.repeat && ['Escape','Enter',' '].includes(e.key))finish();
  }
  window.addEventListener('keydown',key,true);
  // A double click on 「跟著布籃走」 lands its second click here: clicks count as a skip only after
  // 0.4 s, so the film is never skipped by the click that started it (H01 §18.28). Keys skip at once.
  const opened=performance.now();
  root.addEventListener('click',e=>{
    if(performance.now()-opened<400||bar.contains(e.target as Node))return;
    // Played again, only its own button closes it; a tap on the picture holds it still.
    if(replay&&e.target!==skip){if(!bar.hidden)pause(!paused)}
    else finish();
  });
  skip.focus();
  if(short)root.classList.add('short');
  timer=window.setTimeout(finish,short?800:replay?WAIT_REPLAY:WAIT);
  if(short)return;
  // The basket is small and mostly here already; the film does not wait long for it.
  const late=new Promise<null>(r=>window.setTimeout(()=>r(null),2500));
  loadRiver().then(async model=>{
    if(model&&!done)sameBasket(model.scene,(await Promise.race([loadBasket(),late]))?.scene);
    if(done)return;
    clearTimeout(timer);
    if(!model){
      label.textContent='過場動畫沒有載入成功';
      timer=window.setTimeout(finish,replay?1800:0);
      return;
    }
    const shown=film=riverScene(model,hero,canvas);
    shown.render(0);
    const start=performance.now();
    let last=start, frames=0, width=0, height=0;
    bar.hidden=false;
    const tick=(now:number)=>{
      if(done)return;
      if(!paused)t+=Math.max(0,now-last)/1000;
      last=now;
      if(t>=FILM){finish();return}
      try{
        // Held still, it is drawn again only when moved or when the phone is turned.
        if(!paused||moved||width!==canvas.clientWidth||height!==canvas.clientHeight)shown.render(t);
        width=canvas.clientWidth;height=canvas.clientHeight;moved=false;
        slide.value=String(t);
        clock.textContent=`${t.toFixed(2)} 秒`;
        // Under 25 frames a second over the first beat: fewer pixels for the rest.
        if(++frames===12&&now-start>480)shown.soften();
        canvas.style.opacity=String(smooth(0,.35,t));
        cloth.style.opacity=String(smooth(COVER,FILM-.1,t));
        label.textContent=t<1.7?'百衲布廣場　·　收件台':t<4.4?'翻過布邊，走到被單的另一面':'襯裡　·　回線渡口';
        frame=requestAnimationFrame(tick);
      }catch{finish()}
    };
    frame=requestAnimationFrame(tick);
  }).catch(finish);
}