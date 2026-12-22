import './cityLights.css';

/** Little sewn windows on the city map, one per light (game/lights.ts), in base-map pixels. */
const SVG = 'http://www.w3.org/2000/svg';
const add = (to: Element, tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  to.append(el);
  return el;
};

/**
 * A row of windows ending at `right`, standing on `bottom`. `fresh`: the index that lights up now
 * (the station just finished, while its segment is being stitched).
 */
export function drawLights(to: Element, lights: boolean[], right: number, bottom: number, w: number, fresh = -1): void {
  const h = w * 1.25;
  const step = w * 1.16;
  lights.forEach((lit, k) => {
    const x = right - w - (lights.length - 1 - k) * step;
    const g = add(to, 'g', {
      class: `city-light${lit ? ' lit' : ''}${lit && k === fresh ? ' fresh' : ''}`,
      transform: `translate(${x} ${bottom - h})`,
    });
    add(g, 'rect', { class: 'frame', width: w, height: h, rx: w * 0.12 });
    const m = w * 0.14;
    add(g, 'rect', { class: 'pane', x: m, y: m, width: w - 2 * m, height: h - 2 * m });
    add(g, 'path', { class: 'bars', d: `M${w / 2} ${m}V${h - m}M${m} ${h / 2}H${w - m}`, 'stroke-width': w * 0.08 });
  });
}
