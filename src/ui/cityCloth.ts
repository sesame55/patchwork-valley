import * as T from 'three';

// One mesh, two upright UV layouts. Each column bends around the same horizontal seam.
export class CityCloth {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly camera = new T.OrthographicCamera(-1.5, 1.5, .5, -.5, .01, 10);
  private readonly geo = new T.PlaneGeometry(3, 1, 80, 24);
  private readonly colors = new T.BufferAttribute(new Float32Array(this.geo.attributes.position.count * 3), 3);
  constructor(image: HTMLImageElement) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    this.canvas = this.renderer.domElement;
    this.renderer.setSize(1536, 512, false);
    this.camera.position.z = 4;
    for (const side of [0, 1]) {
      const map = new T.Texture(image);
      map.colorSpace = T.SRGBColorSpace;
      map.repeat.set(1, side ? -.5 : .5);
      map.offset.y = .5;
      map.needsUpdate = true;
      const material = new T.MeshBasicMaterial({
        map, side: side ? T.BackSide : T.FrontSide, vertexColors: true,
      });
      const sheet = new T.Mesh(this.geo, material);
      sheet.frustumCulled = false;
      this.scene.add(sheet);
    }
    this.geo.setAttribute('color', this.colors);
  }
  draw(turn: number, grip: number) {
    const { position, uv } = this.geo.attributes;
    const pulse = Math.sin(Math.PI * turn);
    for (let i=0; i<position.count; i++) {
      const x = uv.getX(i), y = uv.getY(i) - .5;
      const lag = Math.abs(grip-x);
      const angle = turn*Math.PI + pulse * (.38*(.45-lag) + .64*y);
      const curl = Math.sin(x * 8 + turn * 3) * pulse;
      const z = y*Math.sin(angle) + .045*curl;
      const scale = 1 + z*.048;
      position.setXYZ(i, (x-0.5)*3*scale, y*Math.cos(angle)*scale + .042*curl, z);
      const light = 1 - pulse*(.23 + .17*Math.cos(8*x+turn*3) + .2*y);
      this.colors.setXYZ(i,light,light,light);
    }
    position.needsUpdate = this.colors.needsUpdate = true;
    this.renderer.render(this.scene,this.camera);
  }
}