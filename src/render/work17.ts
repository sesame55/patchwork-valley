import type { Object3D } from 'three';
import { loadModel } from './models';
import type { Game } from '../game/game';

export const jobs: Record<string,[string,string,string,number,number,number]> = {
  'old-sheet-valley':['resident_valley-kid','arm_L','pinwheel',-.041,-.167,.03],
  'patch-shop':['patcher','SleeveL','hoop',.072,-.204,.042],
  'laundry-lane':['resident_lane-neighbor','sleeve_R','peg',.07,-.184,.165],
  'patchwork-plaza':['resident_plaza-tailor','sleeve_L','ribbon',-.07,-.184,.165],
  'return-ferry':['resident_ferry-receiver','sleeve_R','seal',.07,-.205,.147],
  'bellows-dyehouse':['resident_dye-artisan','sleeve_R','pot',.07,-.205,.152],
  'inverted-post':['resident_post-carrier','sleeve_L','lens',-.124,-.207,.14],
};

export const jobFile = (id: string) => (Object.hasOwn(jobs, id) ? `models/work_${jobs[id][2]}.glb` : undefined);

// The two existing mixers own the child's and patcher's arms. The other five
// have rigid sleeves. Work in local space so the post carrier stays inverted.
export function bindJob(person:Object3D,id:string,tool:Object3D) {
  const [,joint,job,x,y,z]=jobs[id];
  const arm=person.getObjectByName(joint);
  if(!arm) return;
  arm.add(tool);
  tool.position.set(x,y,z);
  const sign=x>0?1:-1;
  const other=person.getObjectByName(sign>0?'sleeve_L':'sleeve_R');
  const head=person.getObjectByName('face');
  const petals=tool.getObjectByName('petals');
  const tape=tool.getObjectByName('tape');
  const cloth=tool.getObjectByName('swatch');
  let phase=0, pause=0, greeting=0;
  return (dt:number,near:boolean,sorting:boolean,reduced:boolean)=>{
    const delta=Math.max(0,Math.min(.1,dt));
    pause+=((near?1:0)-pause)*(1-Math.exp(-delta*10));
    const active=reduced?0:1-pause;
    phase+=delta*active;
    greeting+=delta*pause;
    const t=phase, beat=(1-Math.cos(t*2.6))*.5;
    if(!other) tool.quaternion.copy(arm.quaternion).invert();
    if(petals){
      petals.rotation.z=t*3+.55*Math.sin(t*2);
      tool.rotation.z=.44+.13*Math.sin(t*2)*active;
      return;
    }
    if(job==='hoop'){
      tool.rotation.z=-.24+.12*active*Math.sin(t*3);
      return;
    }
    if(!other) return;
    const post=job==='lens';
    const hit=beat**6;
    const lift=job==='peg'?.53*beat:job==='seal'?.38*(1-hit):
      job==='pot'?.13*Math.sin(t*3):post?.09*beat:.18*beat;
    const reach=job==='seal'?.92*hit:post?.66*beat:.4*beat;
    const work=post&&sorting?.18:active;
    const wave=post?0:Math.max(0,2*pause-1);
    const carry=post?1:Math.min(1,2*(1-pause));
    tool.scale.setScalar(carry);
    tool.visible=carry>.025;
    arm.rotation.set(-(.30+lift*work)*carry, -sign*(.28+reach*work)*carry,
      sign*(wave*(1.87+(reduced?0:.24*Math.sin(greeting*6)))-.14*work),'ZXY');
    tool.quaternion.copy(arm.quaternion).invert();
    if(post&&sorting) other.rotation.set(0,0,other.rotation.z);
    else other.rotation.set(-.24-(job==='pot'?.39*beat:.14*beat)*work,
      sign*(.23+.53*beat)*work,sign*(.1+.12*beat)*work,'ZXY');
    if(head) head.rotation.x=(.11+.09*beat)*work;
    if(cloth) cloth.rotation.z=.27*Math.sin(t*3)*work;
    if(tape) tape.scale.y=.58+.68*beat*work;
    if(post) tool.rotation.z=(-1.18-.40*beat)*work;
    if(job==='seal') tool.rotation.z=-.25*hit*work;
    if(job==='pot') tool.rotation.z=.12*Math.sin(t*2)*work;
  };
}

export function startJob(scene:Object3D,id:string) {
  const file=jobFile(id);
  if(typeof window==='undefined'||!file)return;
  const [name,joint,job]=jobs[id];
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let update:ReturnType<typeof bindJob>, person:Object3D|undefined,tool:Object3D|undefined;
  void loadModel(file).then(gltf=>{tool=gltf?.scene});
  return (game:Game,dt:number)=>{
    if(!tool)return;
    if(!update){
      person=scene.getObjectByName(name);
      if(!person?.getObjectByName(joint))return;
      update=bindJob(person,id,tool);
    }
    if(!person||!update)return;
    const {player,sorter}=game.state;
    const post=job==='lens';
    const near=!post&&Math.abs(player.x-person.position.x)<1.35&&Math.abs(player.y-person.position.y)<.45;
    const sorting=post&&(sorter.basket==='loop'||sorter.basket==='down'||sorter.practice>=0);
    update(dt,near,sorting,media.matches);
  };
}
