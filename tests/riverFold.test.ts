import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/render/riverFold.css', () => ({}));
import * as T from 'three';
import { FILM, basketAt, clearWall, sameBasket, turning, walked } from '../src/render/riverFold';

/* The 04 → 05 film's timing (H01 §18.35). */
const times = Array.from({ length: 661 }, (_, i) => (i / 660) * FILM);

describe('river film timing', () => {
  it('the walker never steps back or jumps, and ends standing on the dock', () => {
    for (let i = 1; i < times.length; i++) {
      const d = walked(times[i]) - walked(times[i - 1]);
      expect(d).toBeGreaterThanOrEqual(-1e-9);
      expect(d).toBeLessThan(0.005);
    }
    expect(walked(0)).toBeCloseTo(-0.178);
    expect(walked(5.6)).toBeCloseTo(1.246);
    expect(walked(FILM)).toBeCloseTo(1.246);
  });

  it('the basket leads all the way, never passes back through the walker, and waits beside them', () => {
    for (const t of times) expect(basketAt(t)).toBeGreaterThan(walked(t) + 0.08);
    expect(basketAt(FILM) - walked(FILM)).toBeLessThan(0.15);
  });

  it('the turn over the edge starts and ends level', () => {
    expect(turning(0)).toBe(0);
    expect(turning(3)).toBeCloseTo(1);
    expect(turning(4.3)).toBe(0);
  });
});

/* What the model has inside the round wall (cloth out to 1.48) is moved clear of it (H01 §18.59). */
describe('river model clear of the wall', () => {
  const part = (points: number[][], m: Partial<T.MeshStandardMaterialParameters>) =>
    new T.Mesh(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3)),
      new T.MeshStandardMaterial(m),
    );
  const at = (m: T.Mesh, i: number) => new T.Vector3().fromBufferAttribute(m.geometry.getAttribute('position'), i);
  const model = () => {
    const fixed = new T.Group();
    fixed.name = 'fixed';
    // Halfway round (x outward, z 0) the steps are at 1.6: a rail point, a lantern cap, a rope knob.
    const brass = part([[1.35, 3.02, 0], [1.3, 2.74, 0.1], [1.61, 2.24, 0.1]], { metalness: 0.59 });
    const wood = part([[1.1, 2.48, -1.5], [-5, 2.48, -1.5], [2.6, 2.5, 1.2]], { color: new T.Color(0.13, 0.03, 0.02) });
    fixed.add(brass, wood);
    const world = new T.Group();
    world.add(fixed);
    return { world, brass, wood };
  };

  it('moves the rail, its lanterns and the end of the eaves, and nothing else', () => {
    const { world, brass, wood } = model();
    clearWall(world);
    expect(at(brass, 0).x).toBeCloseTo(1.905);
    expect(at(brass, 1).x).toBeCloseTo(1.66);
    expect(at(brass, 2).x).toBeCloseTo(1.61);
    expect(at(wood, 0).x).toBeLessThan(0);
    expect(at(wood, 1).x).toBeCloseTo(-5);
    expect(at(wood, 2).x).toBeCloseTo(2.6);
    // Six bars: the rail is held by the wall.
    expect(world.children.length).toBe(7);
  });

  it('leaves a model that is already clear as it is', () => {
    const { world, brass } = model();
    brass.geometry.getAttribute('position').setXYZ(0, 1.95, 3.02, 0).setXYZ(1, 1.62, 2.74, 0.1);
    clearWall(world);
    expect(at(brass, 0).x).toBeCloseTo(1.95);
    expect(at(brass, 1).x).toBeCloseTo(1.62);
    expect(world.children.length).toBe(1);
  });
});

/* The film's basket is the one that waits on 05's bank (H01 §18.60). */
describe('the basket of the film', () => {
  const box = (y: number) => {
    const m = new T.Mesh(new T.BoxGeometry(0.2, 0.1, 0.2));
    m.position.y = y;
    return m;
  };

  it('takes the place of the film’s own, once, and keeps its ring', () => {
    const world = new T.Group(), parcel = new T.Group(), body = box(0.1), ring = box(0.6);
    parcel.name = 'parcel';
    parcel.position.set(0, 4, 1);
    parcel.add(body, ring);
    world.add(parcel);
    const props = new T.Group(), basket = box(0);
    basket.name = 'ferry_basket';
    basket.position.set(-2.3, 2, -0.1);
    props.add(basket);
    sameBasket(world, undefined);
    expect(body.visible).toBe(true);
    sameBasket(world, props);
    sameBasket(world, props);
    expect(body.visible).toBe(false);
    expect(ring.visible).toBe(true);
    expect(parcel.children.filter((o) => o.name === 'ferry_basket').length).toBe(1);
    // Level 5 keeps its own.
    expect(basket.parent).toBe(props);
    expect(basket.position.x).toBe(-2.3);
  });
});
