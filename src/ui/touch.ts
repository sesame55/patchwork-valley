/** No Tab key on a phone: the selection tag has a 「換」 button there (quilt.css). */
const touch = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
export const forTouch = (text: string) => (touch ? text.replace('按 Tab ', '點「換」') : text);
