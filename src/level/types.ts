/** World coordinates: X to the right, Y up, Z toward the camera. Play happens on the Z = 0 plane. */
export interface Vec2 {
  x: number;
  y: number;
}

export interface Range {
  minX: number;
  maxX: number;
}

export interface LevelData {
  name: string;
  /** Height of the walkable top of both banks. */
  bankTop: number;
  /** Height of the valley floor. */
  valleyFloor: number;
  leftBank: Range;
  rightBank: Range;
  /** Horizontal limits for the player. */
  bounds: Range;
  /** Depth of the scenery blocks (Z). The cloth and actor stay at Z = 0. */
  depth: { back: number; front: number };
  spawn: Vec2;
  cloth: {
    /** The end already stitched to the left bank. Never moves. */
    root: Vec2;
    /** Where the loose end rests when no eyelet holds it. */
    hangEnd: Vec2;
    width: number;
    thickness: number;
  };
  eyelets: {
    /** Right bank, top lip: holds the cloth as a bridge. */
    upper: Vec2;
    /** Valley-side wall of the right bank, hidden behind the flap: holds the cloth as a ramp. */
    lower: Vec2;
  };
  flap: {
    /** The flap hangs from this hinge line (along X) in front of the right wall. */
    hingeY: number;
    minX: number;
    maxX: number;
    bottomY: number;
    z: number;
    /** Angle (radians, around X) once flipped up. */
    openAngle: number;
    /** Where the player may flip it: from the bank above, or from the valley floor below. */
    triggerTop: Range;
    triggerBottom: Range;
  };
  latch: Vec2 & { radius: number };
  exit: Vec2 & { halfWidth: number };
}
