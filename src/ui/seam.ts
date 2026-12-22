import type { DoorDef } from '../game/doors';
import { LEVELS, LEVEL_ORDER } from '../level';

/**
 * Walking on to the next station (H01 §18.43): the cloth is pulled in from the side you walk towards
 * and slides off behind you on the next page, with one red thread sewn from station to station. It is
 * the loading cloth itself (index.html #loading), so both pages show the same thing in between: the
 * leaving page writes what is on it to sessionStorage, and a line of script in index.html puts it
 * back before anything else is drawn. Without storage the next page just shows its usual cloth.
 */
export const SEAM_KEY = 'patchwork-valley.seam';

export interface Seam {
  /** Walking direction: the cloth comes from this side and leaves by the other. */
  dir: 1 | -1;
  /** What the patch says: both stations, left to right as you walk them. */
  html: string;
  /** For the goal panel while the next station loads. */
  goal: string;
  /** Height of the scene's box on the page left, so the next one opens on the same layout. */
  stage?: number;
}

const no = (id: string) => String(LEVEL_ORDER.findIndex((L) => L.id === id) + 1).padStart(2, '0');

export function seamFor(d: DoorDef): Seam {
  const mark = (id: string, to: boolean) => `<span${to ? ' class="to"' : ''}><b>${no(id)}</b>${LEVELS[id].name}</span>`;
  const from = mark(d.level, false);
  const to = mark(d.to.level, true);
  return {
    dir: d.dir,
    html: d.dir === 1 ? `${from}<i>→</i>${to}` : `${to}<i>←</i>${from}`,
    goal: `前往 ${no(d.to.level)} ${LEVELS[d.to.level].name}`,
  };
}

/** Pull the cloth over this page (about half a second; view.doorOut leaves once it covers). */
export function pullSeam(s: Seam): void {
  const stage = document.querySelector('.stage')?.getBoundingClientRect().height;
  try {
    sessionStorage.setItem(SEAM_KEY, JSON.stringify({ ...s, stage }));
  } catch {
    // no storage: the next page shows its plain loading cloth
  }
  const el = document.getElementById('loading')!;
  document.getElementById('seam-label')!.innerHTML = s.html;
  el.style.setProperty('--done', '0%');
  el.dataset.dir = String(s.dir);
  el.classList.remove('lift', 'seam-out');
  el.classList.add('seam-on', 'seam-in');
  el.hidden = false;
}

/** What the arrival line says: 「走到」 going on, 「回到」 going back along the road (H01 §18.43). */
export function arrivalLine(here: DoorDef): string {
  const at = LEVELS[here.level].name;
  const from = LEVELS[here.to.level].name;
  const back = no(here.level) < no(here.to.level);
  const side = here.dir === 1 ? '右' : '左';
  return `從${from}沿著修好的路${back ? '回到' : '走到'}${at}。往${side}走進門口，${back ? '再去' : '就回到'}${from}。`;
}
