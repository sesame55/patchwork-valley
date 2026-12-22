import { CityCloth } from './cityCloth';
import './cityFaces.css';

const pairs = ['歪窗與布橋', '工坊的郵件滑道', '曬布架與染缸', '送貨軌道與河階'];
let cloth: CityCloth | undefined;
let simple = false;

export function cityFaces(card: HTMLElement, overview: HTMLElement, note: HTMLElement,
  current: number, make: (index: number) => HTMLElement, icons: string[],
  lights: (to: SVGElement, index: number, x: number) => void) {
  card.classList.add('atlas');
  const head = card.querySelector('.city-head')!;
  const modes = document.createElement('div');
  modes.className = 'atlas-modes';
  const panel = document.createElement('div');
  panel.className = 'atlas-face';
  const stage = document.createElement('div');
  stage.className = 'atlas-stage';
  const image = new Image();
  image.src = import.meta.env.BASE_URL + 'city.webp';
  image.alt = '';
  image.draggable = false;
  const thread = document.createElement('div');
  thread.className = 'atlas-route';
  const windows = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  windows.setAttribute('class', 'atlas-lights');
  windows.setAttribute('viewBox', '0 0 1536 512');
  windows.setAttribute('aria-hidden', 'true');
  const labels = document.createElement('div');
  labels.className = 'atlas-labels';
  const foot = document.createElement('div');
  foot.className = 'atlas-foot';
  const link = document.createElement('button');
  link.className = 'atlas-pair';
  const hint = document.createElement('span');
  hint.textContent = '上下拖曳布面翻看　·　點站名前往';
  foot.append(link,hint);
  stage.append(image,thread,windows);
  panel.append(stage,labels,foot);
  head.insertBefore(modes,head.lastElementChild);
  card.insertBefore(panel,overview);
  let side = current >= 4 ? 1 : 0;
  let col = side ? 7-current : current;
  let moving = false, grip = .5, pos = side, frame = 0;
  let drag: {id:number; y:number} | undefined;
  const buttons = Array.from({length:8},(_,i)=>make(i));
  const idx = (i:number) => side ? 7-i : i;
  const name = (i:number) => buttons[i].querySelector('b')!.textContent!;
  const tabs = ['正面','襯裡','全城總覽'].map((s,i)=>{
    const button = document.createElement('button');
    button.textContent = s;
    button.onclick = () => change(i);
    modes.append(button);
    return button;
  });
  function mark() {
    link.textContent = '↕  ' + pairs[col] + '　' + name(idx(col)) + '  ↔  ' + name(7-idx(col));
    Array.from(labels.children).forEach((el,i)=>el.classList.toggle('paired', i===col));
  }
  function show(next:number, focus=true) {
    side = next;
    moving = false;
    labels.inert = link.inert = false;
    panel.classList.remove('turning');
    cloth?.canvas.remove();
    const all = next===2;
    card.classList.toggle('wide', !all);
    panel.hidden = all;
    overview.hidden = note.hidden = !all;
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed', String(i===next)));
    if (all) {
      overview.querySelector<HTMLElement>('.here.city-station')?.focus();
      return;
    }
    pos=side;
    image.style.top = side ? '-100%' : '0';
    labels.replaceChildren();
    thread.replaceChildren();
    windows.replaceChildren();
    for(let i=0;i<4;i++){
      const station=buttons[idx(i)];
      station.onfocus = station.onmouseenter = () => {col=i;mark()};
      labels.append(station);
      lights(windows, idx(i), 230 + 357.3*i);
      const badge=document.createElement('img');
      badge.src=import.meta.env.BASE_URL+'assets/stations/'+icons[idx(i)];
      badge.alt=''; badge.draggable=false;
      badge.className=station.classList.contains('here')?'current':'';
      badge.style.left=(12.5+25*i)+'%';
      thread.append(badge);
      if(i<3){
        const route=document.createElement('i');
        route.style.left=(12.5+25*i)+'%';
        route.classList.toggle('mended',buttons[idx(side ? i+1:i)].classList.contains('done'));
        thread.append(route);
      }
    }
    mark();
    if(focus) buttons[idx(col)].focus({preventScroll:true});
  }
  function draw(v:number){
    pos=v;
    if(!cloth) return;
    cloth.draw(v,grip);
  }
  function start(){
    if(!image.naturalWidth || simple || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try {cloth ??= new CityCloth(image)} catch {simple=true; return false}
    moving = true;
    stage.append(cloth.canvas);
    panel.classList.add('turning');
    labels.inert = link.inert = true;
    draw(side);
    return true;
  }
  function settle(next:number){
    const from=pos, duration=Math.max(120,Math.abs(next-pos)*700);
    const begin=performance.now();
    function step(now:number){
      if(!card.isConnected || card.closest('[hidden]')) return;
      const t=Math.min(1,Math.max(0,(now-begin)/duration));
      draw(from+(next-from)*t*t*(3-2*t));
      if(t<1) frame=requestAnimationFrame(step);
      else show(next);
    }
    frame=requestAnimationFrame(step);
  }
  function change(next:number){
    if(moving || drag || side===next)return;
    if(side===2 || next===2){show(next);return}
    grip=(col+.5)/4;
    if(start()) settle(next);
    else {show(next);panel.animate([{opacity:.6},{opacity:1}],{duration:100})}
  }
  link.onclick=()=>change(1-side);
  stage.onpointerdown=e=>{
    if(e.button!==0||moving||drag)return;
    const box=stage.getBoundingClientRect();
    grip=(e.clientX-box.left)/box.width;
    col=Math.min(3,Math.max(0,Math.floor(grip*4)));
    mark();
    drag={id:e.pointerId,y:e.clientY};
    stage.setPointerCapture(e.pointerId);
  };
  const distance=(y:number)=>Math.min(1,Math.abs(y-drag!.y)/(stage.clientHeight*.74));
  stage.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const d=distance(e.clientY);
    if(d>.03&&!moving)start();
    if(moving)draw(side?1-d:d);
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId)return;
    const next=e.type==='pointerup'&&distance(e.clientY)>.35?1-side:side;
    drag=undefined;
    if(moving)settle(next);else if(next!==side)change(next);
  };
  modes.setAttribute('role','group');
  modes.setAttribute('aria-label','選擇地圖視角');
  const focusFromOverview = (e: FocusEvent) => {
    const selected = Array.from(overview.querySelectorAll('.city-station')).indexOf(e.target as HTMLElement);
    if (selected >= 0) col = selected < 4 ? selected : 7-selected;
  };
  overview.addEventListener('focusin', focusFromOverview);
  show(side,false);
  return ()=>{cancelAnimationFrame(frame);cloth?.canvas.remove()};
}