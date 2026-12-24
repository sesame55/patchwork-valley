import { FX_STEPS, fxStep, type FxView } from '../render/fx';

/** The button of the ?fx try-out (H01 §18.54): one press, the next look. The address follows along. */
export function mountFxTry(fx: FxView): void {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fx-try';
  b.title = '換一種畫面效果';
  const show = () => {
    b.textContent = `試看：${FX_STEPS[fxStep(fx.mode)].label} ⟳`;
  };
  b.addEventListener('click', () => {
    const next = FX_STEPS[(fxStep(fx.mode) + 1) % FX_STEPS.length];
    fx.mode = { ...next.mode };
    const url = new URL(location.href);
    url.searchParams.set('fx', next.value);
    history.replaceState(history.state, '', url);
    // The level list was written with the address the page opened with.
    for (const o of document.querySelectorAll<HTMLOptionElement>('#levels option')) {
      const to = new URL(o.value, location.href);
      to.searchParams.set('fx', next.value);
      o.value = to.search;
    }
    show();
    b.blur();
  });
  show();
  document.querySelector('.view')!.append(b);
}
