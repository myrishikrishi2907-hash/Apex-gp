import * as THREE from 'three';
import {
  getPitBayLocalZ,
  KERB_HALF_WIDTH,
  PIT_BOX_POS,
  PIT_LANE_END_Z,
  PIT_LANE_START_Z,
  PLAYER_PIT_BAY_INDEX,
  RIVAL_CONFIGS,
  ROAD_HALF_WIDTH,
  TRACK_WAYPOINTS,
  WEATHER_CONFIGS,
  type PitBayMeta,
  type TeamConfig,
  type TrackMeta,
  type TrackWaypoint,
  type WeatherId,
  type WorldObstacle,
} from './types';
import {
  createAsphaltTexture,
  createCheckeredTexture,
  createContactShadowTexture,
  createDrsBoardTexture,
  createGarageSignTexture,
  createGrassTexture,
  createKerbTexture,
  createLollipopTexture,
  createPitBoxTexture,
  createPodiumBackdropTexture,
  createPodiumNumberTexture,
  createSkyDomeTexture,
  drawGarageSign,
} from './textures';

export interface F1CarRig {
  root: THREE.Group;
  drsFlap: THREE.Object3D;
  drsLightMat: THREE.MeshStandardMaterial;
  rainLightMat: THREE.MeshStandardMaterial;
  frontWheelPivots: THREE.Object3D[];
  wheels: THREE.Object3D[];
  updateLivery: (primaryColor: string, accentColor: string) => void;
  dispose: () => void;
}

export interface PitCrewRig {
  root: THREE.Group;
  setTeamColors: (primaryColor: string, accentColor: string) => void;
  update: (
    dt: number,
    mode: 'idle' | 'ready' | 'servicing' | 'release',
    elapsed: number
  ) => void;
  dispose: () => void;
}

export interface CircuitBuild {
  root: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  meta: TrackMeta;
  startLightMats: THREE.MeshStandardMaterial[];
  drsLineMat: THREE.MeshStandardMaterial;
  pitBeaconMat: THREE.MeshStandardMaterial;
  rivalPitBeaconMats: THREE.MeshStandardMaterial[];
  samplePoints: THREE.Vector3[];
  updateGarageSign: (teamName: string, teamNumber: string, primaryColor: string, accentColor: string) => void;
  applyWeather: (weather: WeatherId) => void;
  dispose: () => void;
}

export interface CircuitEnvBuild {
  applyWeather: (weather: WeatherId) => void;
  dispose: () => void;
}

export function createPitTagSprite(
  label: string,
  color: string
): { sprite: THREE.Sprite; dispose: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(13, 16, 22, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 60, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`PIT · ${label}`, 128, 41);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(7.4, 2.3, 1);
  sprite.position.set(0, 4.6, 0);
  sprite.visible = false;
  sprite.renderOrder = 20;
  return {
    sprite,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

function createRibbonsAlongCurve(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  innerOffset: number,
  outerOffset: number,
  y: number,
  uRepeatPerLength: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const totalLen = curve.getLength();
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

    const pLeft = pt.clone().addScaledVector(right, innerOffset);
    const pRight = pt.clone().addScaledVector(right, outerOffset);

    positions.push(pLeft.x, y, pLeft.z, pRight.x, y, pRight.z);
    normals.push(0, 1, 0, 0, 1, 0);

    const v = t * totalLen * uRepeatPerLength;
    uvs.push(0, v, 1, v);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createF1CarMesh(
  bodyColor: string,
  accentColor: string,
  shadowTex: THREE.Texture
): F1CarRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials with varied PBR roughness/metalness
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      metalness: 0.35,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      metalness: 0.25,
      roughness: 0.32,
    })
  );
  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#171a20',
      metalness: 0.25,
      roughness: 0.62,
    })
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.85,
      roughness: 0.22,
    })
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: '#141518',
      metalness: 0.04,
      roughness: 0.9,
    })
  );
  const tyreStripeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444', // Soft compound ring
      roughness: 0.55,
      metalness: 0.1,
    })
  );
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0b1020',
      metalness: 0.9,
      roughness: 0.1,
      clearcoat: 1.0,
    })
  );
  const drsLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.3,
      metalness: 0.2,
    })
  );
  const rainLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ff2b2b',
      emissive: '#e10600',
      emissiveIntensity: 0.7,
      roughness: 0.25,
    })
  );

  // Soft grounded contact shadow
  const shadowGeo = track(new THREE.PlaneGeometry(3.4, 6.4));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.045;
  root.add(shadowMesh);

  // 1. Floor plank & undertray
  const floor = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 0.08, 4.6)), carbonMat);
  floor.position.set(0, 0.18, -0.15);
  floor.castShadow = true;
  floor.receiveShadow = true;
  root.add(floor);

  // 2. Main tapered monocoque chassis
  const mono = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.44, 3.6)), paintMat);
  mono.position.set(0, 0.46, 0.05);
  mono.castShadow = true;
  root.add(mono);

  // 3. Sculpted nose cone extending toward +Z
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.44, 0);
  noseShape.lineTo(0.44, 0);
  noseShape.lineTo(0.24, 1.55);
  noseShape.lineTo(-0.24, 1.55);
  noseShape.closePath();
  const noseGeo = track(
    new THREE.ExtrudeGeometry(noseShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    })
  );
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, paintMat);
  nose.position.set(0, 0.56, 1.5);
  nose.rotation.x = 0.09;
  nose.castShadow = true;
  root.add(nose);

  // Racing stripe accent down nose & engine cover
  const noseStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.03, 2.1)), accentMat);
  noseStripe.position.set(0, 0.58, 1.8);
  noseStripe.rotation.x = 0.09;
  root.add(noseStripe);

  // 4. Sculpted left & right sidepods with intakes
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.36, 2.15)), paintMat);
    pod.position.set(side * 0.72, 0.41, -0.35);
    pod.castShadow = true;
    root.add(pod);

    const intake = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.2, 0.14)), carbonMat);
    intake.position.set(side * 0.72, 0.43, 0.72);
    root.add(intake);

    const barge = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.34, 0.7)), carbonMat);
    barge.position.set(side * 0.98, 0.34, 0.55);
    root.add(barge);
  }

  // 5. Engine cover shark fin & airbox intake
  const airbox = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.4, 1.4)), paintMat);
  airbox.position.set(0, 0.84, -0.95);
  airbox.castShadow = true;
  root.add(airbox);

  const airIntake = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.2, 0.12)), carbonMat);
  airIntake.position.set(0, 0.93, -0.25);
  root.add(airIntake);

  const sharkFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.35, 1.25)), accentMat);
  sharkFin.position.set(0, 0.96, -1.65);
  root.add(sharkFin);

  // 6. T-cam pod on top of airbox
  const tcamStem = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.16, 0.12)), carbonMat);
  tcamStem.position.set(0, 1.1, -0.45);
  root.add(tcamStem);
  const tcamBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.06, 0.16)), accentMat);
  tcamBar.position.set(0, 1.18, -0.45);
  root.add(tcamBar);

  // 7. Cockpit surround, driver helmet & visor
  const cockpitRecess = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.12, 1.05)), carbonMat);
  cockpitRecess.position.set(0, 0.66, 0.2);
  root.add(cockpitRecess);

  const helmet = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 16, 12)), accentMat);
  helmet.position.set(0, 0.83, -0.02);
  root.add(helmet);

  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.1, 0.18)), visorMat);
  visor.position.set(0, 0.84, 0.14);
  root.add(visor);

  // 8. Safety Halo arch
  const haloRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.042, 8, 20, Math.PI)), carbonMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.set(0, 0.9, 0.1);
  haloRing.scale.set(1, 1.35, 1);
  root.add(haloRing);

  const haloPillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.04, 0.36, 8)), carbonMat);
  haloPillar.position.set(0, 0.78, 0.6);
  haloPillar.rotation.x = -0.35;
  root.add(haloPillar);

  // 9. Front wing assembly + endplates
  const frontWingMain = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.07, 0.56)), carbonMat);
  frontWingMain.position.set(0, 0.17, 2.75);
  frontWingMain.castShadow = true;
  root.add(frontWingMain);

  const frontWingFlap = new THREE.Mesh(track(new THREE.BoxGeometry(2.45, 0.05, 0.26)), paintMat);
  frontWingFlap.position.set(0, 0.23, 2.55);
  frontWingFlap.rotation.x = 0.2;
  root.add(frontWingFlap);

  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.34, 0.72)), paintMat);
    endplate.position.set(side * 1.28, 0.28, 2.72);
    root.add(endplate);
  }

  // 10. Rear wing assembly + endplates + animated DRS flap
  const rearWingBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.07, 0.42)), carbonMat);
  rearWingBase.position.set(0, 0.94, -2.42);
  rearWingBase.castShadow = true;
  root.add(rearWingBase);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.62, 0.18)), carbonMat);
    pillar.position.set(side * 0.24, 0.64, -2.35);
    root.add(pillar);

    const endplate = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.72, 0.66)), paintMat);
    endplate.position.set(side * 0.8, 0.94, -2.4);
    endplate.castShadow = true;
    root.add(endplate);
  }

  // Pivot group at rear leading edge of the DRS flap
  const drsPivot = new THREE.Group();
  drsPivot.position.set(0, 1.12, -2.26);
  const drsFlapMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.52, 0.06, 0.34)), drsLightMat);
  drsFlapMesh.position.set(0, 0, -0.15);
  drsFlapMesh.castShadow = true;
  drsPivot.add(drsFlapMesh);
  root.add(drsPivot);

  // Rear rain light + twin exhaust diffuser
  const diffuser = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.24, 0.25)), carbonMat);
  diffuser.position.set(0, 0.24, -2.36);
  root.add(diffuser);
  const rainLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.2, 0.06)), rainLightMat);
  rainLight.position.set(0, 0.32, -2.49);
  root.add(rainLight);

  // 11. Four wheels with steering pivots, rims, and soft compound stripes
  const wheelGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.44, 22));
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 12));
  rimGeo.rotateZ(Math.PI / 2);
  const ringGeo = track(new THREE.TorusGeometry(0.32, 0.032, 8, 22));
  ringGeo.rotateY(Math.PI / 2);

  const frontWheelPivots: THREE.Object3D[] = [];
  const wheels: THREE.Object3D[] = [];

  const wheelDefs = [
    { x: 1.14, z: 1.56, front: true },
    { x: -1.14, z: 1.56, front: true },
    { x: 1.18, z: -1.62, front: false },
    { x: -1.18, z: -1.62, front: false },
  ];

  for (const def of wheelDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(def.x, 0.42, def.z);
    if (def.front) {
      frontWheelPivots.push(pivot);
    }

    const spinGroup = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, rubberMat);
    tyre.castShadow = true;
    spinGroup.add(tyre);

    const rim = new THREE.Mesh(rimGeo, metalMat);
    spinGroup.add(rim);

    const outerRing = new THREE.Mesh(ringGeo, tyreStripeMat);
    outerRing.position.x = Math.sign(def.x) * 0.22;
    spinGroup.add(outerRing);

    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);

    // Suspension wishbone arm
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.05, 0.09)), carbonMat);
    arm.position.set(def.x * 0.65, 0.39, def.z);
    root.add(arm);
  }

  return {
    root,
    drsFlap: drsPivot,
    drsLightMat,
    rainLightMat,
    frontWheelPivots,
    wheels,
    updateLivery: (primaryColor: string, accentColor: string) => {
      paintMat.color.set(primaryColor);
      accentMat.color.set(accentColor);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

interface CrewMemberRuntime {
  group: THREE.Group;
  idlePos: THREE.Vector3;
  readyPos: THREE.Vector3;
  workPos: THREE.Vector3;
  facingY: number;
  gunSpark?: THREE.Mesh;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
}

export function createPitCrew(primaryColor: string, accentColor: string): PitCrewRig {
  const root = new THREE.Group();
  root.position.set(PIT_BOX_POS.x, 0, PIT_BOX_POS.z);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const suitMat = track(
    new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.72, metalness: 0.08 })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45, metalness: 0.15 })
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85, metalness: 0.1 })
  );
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#0b1020', metalness: 0.85, roughness: 0.14 })
  );
  const gunMat = track(
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.25 })
  );
  const sparkMat = track(
    new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 })
  );

  const stopTex = track(createLollipopTexture('STOP', '#dc2626', '#ffffff'));
  const goTex = track(createLollipopTexture('GO', '#16a34a', '#ffffff'));
  const lollipopStopMat = track(new THREE.MeshStandardMaterial({ map: stopTex, roughness: 0.3 }));
  const lollipopGoMat = track(new THREE.MeshStandardMaterial({ map: goTex, roughness: 0.3 }));

  const legGeo = track(new THREE.BoxGeometry(0.18, 0.74, 0.2));
  const torsoGeo = track(new THREE.BoxGeometry(0.46, 0.62, 0.28));
  const chestStripeGeo = track(new THREE.BoxGeometry(0.48, 0.12, 0.3));
  const headGeo = track(new THREE.SphereGeometry(0.19, 12, 10));
  const visorGeo = track(new THREE.BoxGeometry(0.24, 0.09, 0.16));
  const armGeo = track(new THREE.BoxGeometry(0.14, 0.48, 0.14));
  const gunGeo = track(new THREE.BoxGeometry(0.14, 0.16, 0.36));
  const sparkGeo = track(new THREE.TorusGeometry(0.22, 0.03, 6, 12));

  function buildMechanic(isGunner: boolean): {
    group: THREE.Group;
    leftArm: THREE.Object3D;
    rightArm: THREE.Object3D;
    gunSpark?: THREE.Mesh;
  } {
    const g = new THREE.Group();
    const legL = new THREE.Mesh(legGeo, suitMat);
    legL.position.set(-0.12, 0.37, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, suitMat);
    legR.position.set(0.12, 0.37, 0);
    legR.castShadow = true;
    g.add(legL, legR);

    const torso = new THREE.Mesh(torsoGeo, suitMat);
    torso.position.set(0, 1.02, 0);
    torso.castShadow = true;
    g.add(torso);

    const stripe = new THREE.Mesh(chestStripeGeo, accentMat);
    stripe.position.set(0, 1.08, 0);
    g.add(stripe);

    const helmet = new THREE.Mesh(headGeo, accentMat);
    helmet.position.set(0, 1.52, 0);
    helmet.castShadow = true;
    g.add(helmet);

    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.53, 0.13);
    g.add(visor);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.3, 1.24, 0);
    const leftMesh = new THREE.Mesh(armGeo, darkMat);
    leftMesh.position.set(0, -0.2, 0.08);
    leftMesh.rotation.x = -0.5;
    leftArm.add(leftMesh);
    g.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.3, 1.24, 0);
    const rightMesh = new THREE.Mesh(armGeo, darkMat);
    rightMesh.position.set(0, -0.2, 0.08);
    rightMesh.rotation.x = -0.5;
    rightArm.add(rightMesh);
    g.add(rightArm);

    let gunSpark: THREE.Mesh | undefined;
    if (isGunner) {
      const gun = new THREE.Mesh(gunGeo, gunMat);
      gun.position.set(0, -0.28, 0.32);
      rightArm.add(gun);

      gunSpark = new THREE.Mesh(sparkGeo, sparkMat);
      gunSpark.position.set(0, -0.28, 0.56);
      gunSpark.visible = false;
      rightArm.add(gunSpark);
    }

    return { group: g, leftArm, rightArm, gunSpark };
  }

  // 4 Tyre Gunners positioned along garage wall initially, moving right up to the 4 wheels
  const gunnerDefs = [
    { idle: [-4.6, 0, 2.2], ready: [-3.1, 0, 1.9], work: [-2.05, 0, 1.55], facing: Math.PI / 2 },
    { idle: [-4.6, 0, -2.0], ready: [-3.1, 0, -1.9], work: [-2.05, 0, -1.6], facing: Math.PI / 2 },
    { idle: [4.2, 0, 2.2], ready: [3.2, 0, 1.9], work: [2.05, 0, 1.55], facing: -Math.PI / 2 },
    { idle: [4.2, 0, -2.0], ready: [3.2, 0, -1.9], work: [2.05, 0, -1.6], facing: -Math.PI / 2 },
  ];

  const members: CrewMemberRuntime[] = [];
  for (const gd of gunnerDefs) {
    const built = buildMechanic(true);
    built.group.position.set(gd.idle[0], gd.idle[1], gd.idle[2]);
    built.group.rotation.y = gd.facing;
    root.add(built.group);
    members.push({
      group: built.group,
      idlePos: new THREE.Vector3(gd.idle[0], gd.idle[1], gd.idle[2]),
      readyPos: new THREE.Vector3(gd.ready[0], gd.ready[1], gd.ready[2]),
      workPos: new THREE.Vector3(gd.work[0], gd.work[1], gd.work[2]),
      facingY: gd.facing,
      gunSpark: built.gunSpark,
      leftArm: built.leftArm,
      rightArm: built.rightArm,
    });
  }

  // Front Jack / Lollipop Man
  const lollipopBuilt = buildMechanic(false);
  const lollipopPolePivot = new THREE.Group();
  lollipopPolePivot.position.set(0, 1.05, 0.25);
  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8)), darkMat);
  pole.position.set(0, 1.15, 0);
  lollipopPolePivot.add(pole);
  const discGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 20));
  discGeo.rotateX(Math.PI / 2);
  const discStop = new THREE.Mesh(discGeo, lollipopStopMat);
  discStop.position.set(0, 2.38, 0.02);
  const discGo = new THREE.Mesh(discGeo, lollipopGoMat);
  discGo.position.set(0, 2.38, -0.02);
  discGo.visible = false;
  lollipopPolePivot.add(discStop, discGo);
  lollipopBuilt.group.add(lollipopPolePivot);

  const frontJack: CrewMemberRuntime = {
    group: lollipopBuilt.group,
    idlePos: new THREE.Vector3(-4.6, 0, 4.4),
    readyPos: new THREE.Vector3(-2.6, 0, 4.4),
    workPos: new THREE.Vector3(0, 0, 4.15),
    facingY: Math.PI,
    leftArm: lollipopBuilt.leftArm,
    rightArm: lollipopBuilt.rightArm,
  };
  frontJack.group.position.copy(frontJack.idlePos);
  frontJack.group.rotation.y = frontJack.facingY;
  root.add(frontJack.group);
  members.push(frontJack);

  // Rear Jack Mechanic
  const rearJackBuilt = buildMechanic(false);
  const rearJack: CrewMemberRuntime = {
    group: rearJackBuilt.group,
    idlePos: new THREE.Vector3(-4.6, 0, -4.4),
    readyPos: new THREE.Vector3(-2.6, 0, -4.2),
    workPos: new THREE.Vector3(0, 0, -3.75),
    facingY: 0,
    leftArm: rearJackBuilt.leftArm,
    rightArm: rearJackBuilt.rightArm,
  };
  rearJack.group.position.copy(rearJack.idlePos);
  rearJack.group.rotation.y = rearJack.facingY;
  root.add(rearJack.group);
  members.push(rearJack);

  return {
    root,
    setTeamColors: (nextPrimary: string, nextAccent: string) => {
      suitMat.color.set(nextPrimary);
      accentMat.color.set(nextAccent);
    },
    update: (dt: number, mode: 'idle' | 'ready' | 'servicing' | 'release', elapsed: number) => {
      const moveLerp = 1 - Math.exp(-(mode === 'servicing' ? 11 : 6) * dt);

      for (let i = 0; i < members.length; i++) {
        const m = members[i];
        const target =
          mode === 'servicing' || mode === 'release'
            ? m.workPos
            : mode === 'ready'
            ? m.readyPos
            : m.idlePos;
        m.group.position.lerp(target, moveLerp);

        // Kneel/bob animation during active tyre change
        const isGunner = i < 4;
        if (mode === 'servicing') {
          const kneelY = isGunner ? -0.34 + Math.sin(elapsed * 22 + i) * 0.04 : -0.14;
          m.group.position.y = THREE.MathUtils.damp(m.group.position.y, kneelY, 12, dt);
          if (m.gunSpark) {
            m.gunSpark.visible = Math.sin(elapsed * 32 + i * 1.4) > 0;
            m.gunSpark.rotation.z = elapsed * 18;
            const s = 0.75 + Math.sin(elapsed * 26 + i) * 0.35;
            m.gunSpark.scale.set(s, s, s);
          }
          if (m.leftArm && m.rightArm && isGunner) {
            m.rightArm.rotation.x = -0.35 + Math.sin(elapsed * 28 + i) * 0.14;
            m.leftArm.rotation.x = -0.3 + Math.cos(elapsed * 22 + i) * 0.1;
          }
        } else {
          m.group.position.y = THREE.MathUtils.damp(m.group.position.y, 0, 10, dt);
          if (m.gunSpark) m.gunSpark.visible = false;
          if (m.leftArm && m.rightArm) {
            m.rightArm.rotation.x = THREE.MathUtils.damp(m.rightArm.rotation.x, 0, 8, dt);
            m.leftArm.rotation.x = THREE.MathUtils.damp(m.leftArm.rotation.x, 0, 8, dt);
          }
        }
      }

      // Lollipop sign state
      const isGo = mode === 'release';
      discStop.visible = !isGo;
      discGo.visible = isGo;
      const targetTilt = mode === 'servicing' ? 0.25 : mode === 'release' ? -0.38 : -0.65;
      lollipopPolePivot.rotation.x = THREE.MathUtils.damp(
        lollipopPolePivot.rotation.x,
        targetTilt,
        10,
        dt
      );
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildCircuitEnvironment(
  scene: THREE.Scene,
  maxAnisotropy: number,
  initialWeather: WeatherId = 'pleasant'
): CircuitEnvBuild {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Sky dome (expanded for longer GP circuits)
  let skyTex = createSkyDomeTexture(initialWeather);
  const skyGeo = track(new THREE.SphereGeometry(1180, 24, 16));
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Extended grass/snow/desert ground terrain (no floating box edge)
  let grassTex = createGrassTexture(maxAnisotropy, initialWeather);
  const groundGeo = track(new THREE.PlaneGeometry(2800, 2800));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: initialWeather === 'snow' ? 0.88 : 0.96,
      metalness: 0.0,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(170, -0.02, 85);
  ground.receiveShadow = true;
  scene.add(ground);

  // Rolling distant horizon hills so the landscape feels grounded & natural
  const hillMat = track(
    new THREE.MeshStandardMaterial({ color: WEATHER_CONFIGS[initialWeather].hillColor, roughness: 0.98 })
  );
  const hillGeo = track(new THREE.ConeGeometry(165, 64, 12));
  const hillDefs = [
    { x: -420, z: 380, sx: 1.9, sy: 1.0, sz: 1.6 },
    { x: 180, z: 760, sx: 2.4, sy: 1.15, sz: 1.4 },
    { x: 780, z: 180, sx: 2.0, sy: 1.25, sz: 2.1 },
    { x: 290, z: -590, sx: 2.5, sy: 1.1, sz: 1.4 },
    { x: -390, z: -390, sx: 1.7, sy: 0.95, sz: 1.8 },
  ];
  for (const h of hillDefs) {
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(h.x, 25 * h.sy, h.z);
    hill.scale.set(h.sx, h.sy, h.sz);
    scene.add(hill);
  }

  return {
    applyWeather: (weather: WeatherId) => {
      const nextSky = createSkyDomeTexture(weather);
      skyMat.map = nextSky;
      skyMat.needsUpdate = true;
      skyTex.dispose();
      skyTex = nextSky;

      const nextGrass = createGrassTexture(maxAnisotropy, weather);
      groundMat.map = nextGrass;
      groundMat.roughness = weather === 'snow' ? 0.86 : weather === 'wet' ? 0.65 : 0.96;
      groundMat.needsUpdate = true;
      grassTex.dispose();
      grassTex = nextGrass;

      hillMat.color.set(WEATHER_CONFIGS[weather].hillColor);
    },
    dispose: () => {
      skyTex.dispose();
      grassTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildCircuitScene(
  scene: THREE.Scene,
  maxAnisotropy: number,
  waypoints: TrackWaypoint[] = TRACK_WAYPOINTS,
  isCustom = false,
  team?: TeamConfig,
  initialWeather: WeatherId = 'pleasant'
): CircuitBuild {
  const root = new THREE.Group();
  scene.add(root);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const obstacles: WorldObstacle[] = [];

  // Smooth closed CatmullRom spline through waypoints
  const activePoints = waypoints.length >= 4 ? waypoints : TRACK_WAYPOINTS;
  const controlPts = activePoints.map((p) => new THREE.Vector3(p.x, 0, p.z));
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const sampleCount = 340;
  const samplePoints = curve.getSpacedPoints(sampleCount);
  const lengthMeters = Math.round(curve.getLength());

  // Bounds calculation
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const sp of samplePoints) {
    if (sp.x < minX) minX = sp.x;
    if (sp.x > maxX) maxX = sp.x;
    if (sp.z < minZ) minZ = sp.z;
    if (sp.z > maxZ) maxZ = sp.z;
  }

  // Start frame aligned strictly to curve tangent at t = 0
  const startPt = curve.getPointAt(0);
  const startTan = curve.getTangentAt(0).normalize();
  const startAngle = Math.atan2(startTan.x, startTan.z);
  const localToWorldXZ = (lx: number, lz: number) => ({
    x: startPt.x + lx * Math.cos(startAngle) + lz * Math.sin(startAngle),
    z: startPt.z - lx * Math.sin(startAngle) + lz * Math.cos(startAngle),
  });

  // Road surface ribbon (dynamic per climate)
  const wCfg = WEATHER_CONFIGS[initialWeather];
  let asphaltTex = createAsphaltTexture(maxAnisotropy, initialWeather);
  const roadGeo = track(createRibbonsAlongCurve(curve, sampleCount, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.03, 0.04));
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: wCfg.roadRoughness,
      metalness: wCfg.roadMetalness,
      envMapIntensity: wCfg.wetSheen ? 1.55 : 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  // Alternating red/white rumble kerbs on both shoulders
  const kerbTex = track(createKerbTexture(maxAnisotropy));
  const kerbMat = track(
    new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const leftKerbGeo = track(
    createRibbonsAlongCurve(curve, sampleCount, -KERB_HALF_WIDTH, -ROAD_HALF_WIDTH + 0.15, 0.038, 0.12)
  );
  const rightKerbGeo = track(
    createRibbonsAlongCurve(curve, sampleCount, ROAD_HALF_WIDTH - 0.15, KERB_HALF_WIDTH, 0.038, 0.12)
  );
  const leftKerb = new THREE.Mesh(leftKerbGeo, kerbMat);
  leftKerb.receiveShadow = true;
  const rightKerb = new THREE.Mesh(rightKerbGeo, kerbMat);
  rightKerb.receiveShadow = true;
  root.add(leftKerb, rightKerb);

  // Local frame anchored to Start / Finish straight so all structures fit ANY track
  const startFrame = new THREE.Group();
  startFrame.position.set(startPt.x, 0, startPt.z);
  startFrame.rotation.y = startAngle;
  root.add(startFrame);

  // Start / Finish checkered strip
  const checkerTex = track(createCheckeredTexture(maxAnisotropy));
  const startLineGeo = track(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 1.98, 3.6));
  const startLineMat = track(
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const startLine = new THREE.Mesh(startLineGeo, startLineMat);
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.046, 12.2);
  startLine.receiveShadow = true;
  startFrame.add(startLine);

  // Grid boxes behind start line for all 11 starters
  const gridMarkMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.8 }));
  const gridFrontGeo = track(new THREE.BoxGeometry(2.8, 0.02, 0.25));
  for (let i = 0; i < 11; i++) {
    const laneX = i === 0 ? 0 : i % 2 === 1 ? -4.2 : 4.2;
    const slotZ = -i * 8.2;
    const front = new THREE.Mesh(gridFrontGeo, gridMarkMat);
    front.position.set(laneX, 0.042, slotZ + 3.4);
    startFrame.add(front);
  }

  // Overhead Start / Finish Gantry with 5 physical red light pods
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.65, roughness: 0.35 }));
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(0, 0, 12.2);

  for (const sx of [-17.4, 17.4]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 8.6, 1.1)), steelMat);
    pillar.position.set(sx, 4.3, 0);
    pillar.castShadow = true;
    gantryGroup.add(pillar);
    const wp = localToWorldXZ(sx, 12.2);
    obstacles.push({ kind: 'circle', label: 'Start gantry pillar', x: wp.x, z: wp.z, radius: 0.9 });
  }
  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(36.0, 1.5, 1.5)), steelMat);
  bridge.position.set(0, 8.2, 0);
  bridge.castShadow = true;
  gantryGroup.add(bridge);

  const housing = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 2.2, 0.9)), steelMat);
  housing.position.set(0, 7.6, -0.75);
  gantryGroup.add(housing);

  const startLightMats: THREE.MeshStandardMaterial[] = [];
  const podGeo = track(new THREE.SphereGeometry(0.55, 16, 12));
  for (let i = 0; i < 5; i++) {
    const lm = track(
      new THREE.MeshStandardMaterial({
        color: '#2b0909',
        emissive: '#ff1111',
        emissiveIntensity: 0,
        roughness: 0.2,
      })
    );
    startLightMats.push(lm);
    const bulb = new THREE.Mesh(podGeo, lm);
    bulb.position.set(-4.4 + i * 2.2, 7.6, -1.15);
    gantryGroup.add(bulb);
  }
  startFrame.add(gantryGroup);

  // Pick the clearest side of the start straight for the FULL 11-bay pit lane on custom tracks
  let pitSide: -1 | 1 = -1;
  if (isCustom) {
    const scoreSide = (side: -1 | 1): number => {
      let minClear = Infinity;
      const testXs = [side * 23, side * 36];
      const testZs = [-14, 14, 42, 70, 98, 126, 154, 174];
      for (const lx of testXs) {
        for (const lz of testZs) {
          const wp = localToWorldXZ(lx, lz);
          for (let i = 0; i < samplePoints.length; i += 2) {
            const t = i / Math.max(1, samplePoints.length - 1);
            // Ignore the immediate start straight section itself
            if (t < 0.19 || t > 0.86) continue;
            const sp = samplePoints[i];
            const d = Math.hypot(wp.x - sp.x, wp.z - sp.z);
            if (d < minClear) minClear = d;
          }
        }
      }
      return minClear;
    };
    const rightClear = scoreSide(-1);
    const leftClear = scoreSide(1);
    pitSide = leftClear > rightClear ? 1 : -1;
  }

  const pitLocalX = pitSide * Math.abs(PIT_BOX_POS.x);
  const pitSign = pitSide; // -1 for right side (-X), +1 for left side (+X)
  const standSign = -pitSide;
  const pitCenterZ = 80;

  // Full-length pit lane tarmac + angled entry/exit aprons connecting cleanly to the wider straight
  const pitTarmacMat = track(
    new THREE.MeshStandardMaterial({
      color: wCfg.pitColor,
      roughness: wCfg.wetSheen ? 0.34 : 0.9,
      metalness: wCfg.wetSheen ? 0.2 : 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const pitLane = new THREE.Mesh(track(new THREE.PlaneGeometry(11.8, 164)), pitTarmacMat);
  pitLane.rotation.x = -Math.PI / 2;
  pitLane.position.set(pitLocalX, 0.028, pitCenterZ);
  pitLane.receiveShadow = true;
  startFrame.add(pitLane);

  const pitEntry = new THREE.Mesh(track(new THREE.PlaneGeometry(12.0, 28)), pitTarmacMat);
  pitEntry.rotation.x = -Math.PI / 2;
  pitEntry.rotation.z = -pitSign * 0.3;
  pitEntry.position.set(pitSign * 18.8, 0.026, -11);
  startFrame.add(pitEntry);

  const pitExit = new THREE.Mesh(track(new THREE.PlaneGeometry(12.0, 28)), pitTarmacMat);
  pitExit.rotation.x = -Math.PI / 2;
  pitExit.rotation.z = pitSign * 0.3;
  pitExit.position.set(pitSign * 18.8, 0.026, 171);
  startFrame.add(pitExit);

  // Subtle dashed pit speed lane divider stripe down the entire pit straight
  const pitLineMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }));
  const pitFastLine = new THREE.Mesh(track(new THREE.PlaneGeometry(0.28, 152)), pitLineMat);
  pitFastLine.rotation.x = -Math.PI / 2;
  pitFastLine.position.set(pitLocalX - pitSign * 4.4, 0.036, pitCenterZ);
  startFrame.add(pitFastLine);

  // Build 11 individual pit boxes (0..9 = rivals, 10 = player at the very end of pit lane)
  const pitBoxTex = track(createPitBoxTexture(maxAnisotropy));
  const pitBoxGeo = track(new THREE.PlaneGeometry(7.2, 9.8));
  const playerPitBoxMat = track(
    new THREE.MeshStandardMaterial({
      map: pitBoxTex,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const pitBays: PitBayMeta[] = [];

  for (let bayIdx = 0; bayIdx < 11; bayIdx++) {
    const localZ = getPitBayLocalZ(bayIdx);
    const bayWorld = localToWorldXZ(pitLocalX, localZ);
    pitBays.push({
      index: bayIdx,
      x: bayWorld.x,
      z: bayWorld.z,
      angle: startAngle,
      localZ,
    });

    const isPlayerBay = bayIdx === PLAYER_PIT_BAY_INDEX;
    const mat = isPlayerBay
      ? playerPitBoxMat
      : track(
          new THREE.MeshStandardMaterial({
            map: pitBoxTex,
            color: '#d4d4d8',
            roughness: 0.82,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          })
        );
    const box = new THREE.Mesh(pitBoxGeo, mat);
    box.rotation.x = -Math.PI / 2;
    box.position.set(pitLocalX, 0.044, localZ);
    startFrame.add(box);

    // Small team-color edge strip beside each rival pit box
    if (!isPlayerBay) {
      const cfg = RIVAL_CONFIGS[bayIdx];
      const strip = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.65, 9.8)),
        track(new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.5 }))
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(pitLocalX + pitSign * 3.8, 0.046, localZ);
      startFrame.add(strip);
    }
  }

  // Player bay glowing beacon post (at the final bay at the end of the pit lane)
  const playerBayZ = getPitBayLocalZ(PLAYER_PIT_BAY_INDEX);
  const pitBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#facc15',
      emissiveIntensity: 0.65,
      roughness: 0.25,
    })
  );
  const pitSignPost = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.2, 0.45)), steelMat);
  pitSignPost.position.set(pitSign * 29.0, 2.6, playerBayZ);
  startFrame.add(pitSignPost);
  const pitSignWp = localToWorldXZ(pitSign * 29.0, playerBayZ);
  obstacles.push({ kind: 'circle', label: 'Pit bay post', x: pitSignWp.x, z: pitSignWp.z, radius: 0.55 });
  const pitBeacon = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.7, 3.2)), pitBeaconMat);
  pitBeacon.position.set(pitSign * 29.0, 5.2, playerBayZ);
  startFrame.add(pitBeacon);

  // Full-length pit wall & garage building covering all 11 team bays
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 }));
  const pitWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 1.15, 152)), concreteMat);
  pitWall.position.set(pitSign * 16.9, 0.58, pitCenterZ);
  pitWall.castShadow = true;
  pitWall.receiveShadow = true;
  startFrame.add(pitWall);
  const pitWallWp = localToWorldXZ(pitSign * 16.9, pitCenterZ);
  obstacles.push({
    kind: 'obb',
    label: 'Pit wall',
    cx: pitWallWp.x,
    cz: pitWallWp.z,
    halfW: 0.4,
    halfD: 76.0,
    angle: startAngle,
  });

  const garageMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.25 }));
  const roofMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55, metalness: 0.35 }));
  const garageDoorMat = track(new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.9 }));
  const garageBody = new THREE.Mesh(track(new THREE.BoxGeometry(12, 6.2, 148)), garageMat);
  garageBody.position.set(pitSign * 35.8, 3.1, pitCenterZ);
  garageBody.castShadow = true;
  garageBody.receiveShadow = true;
  startFrame.add(garageBody);
  const garageWp = localToWorldXZ(pitSign * 35.8, pitCenterZ);
  obstacles.push({
    kind: 'obb',
    label: 'Pit lane building',
    cx: garageWp.x,
    cz: garageWp.z,
    halfW: 6.0,
    halfD: 74.0,
    angle: startAngle,
  });
  const garageRoof = new THREE.Mesh(track(new THREE.BoxGeometry(14.5, 0.65, 152)), roofMat);
  garageRoof.position.set(pitSign * 34.8, 6.5, pitCenterZ);
  garageRoof.castShadow = true;
  startFrame.add(garageRoof);

  const initPrimary = team?.primaryColor ?? '#e10600';
  const initAccent = team?.accentColor ?? '#ffffff';
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: initPrimary, roughness: 0.35 }));
  const playerGarageStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.55, 11.4)), stripeMat);
  playerGarageStripe.position.set(pitSign * 29.6, 5.6, playerBayZ);
  startFrame.add(playerGarageStripe);

  // Shared recessed garage door geometry for all 11 bays
  const doorGeo = track(new THREE.PlaneGeometry(7.8, 3.0));
  const dividerGeo = track(new THREE.BoxGeometry(0.45, 6.0, 0.45));
  const fasciaGeo = track(new THREE.PlaneGeometry(10.8, 2.1));

  const { canvas: garageSignCanvas, texture: garageSignTex } = createGarageSignTexture(
    team?.name ?? 'Scuderia Apex',
    team?.number ?? '16',
    initPrimary,
    initAccent,
    maxAnisotropy
  );
  track(garageSignTex);
  const garageSignMat = track(
    new THREE.MeshStandardMaterial({
      map: garageSignTex,
      roughness: 0.32,
      metalness: 0.15,
    })
  );

  const rivalPitBeaconMats: THREE.MeshStandardMaterial[] = [];
  const rivalBeaconPostGeo = track(new THREE.BoxGeometry(0.28, 6.2, 0.28));
  const rivalBeaconBulbGeo = track(new THREE.BoxGeometry(1.15, 0.65, 2.4));

  for (let bayIdx = 0; bayIdx < 11; bayIdx++) {
    const lz = getPitBayLocalZ(bayIdx);

    const door = new THREE.Mesh(doorGeo, garageDoorMat);
    door.rotation.y = pitSign === -1 ? Math.PI / 2 : -Math.PI / 2;
    door.position.set(pitSign * 29.74, 1.5, lz);
    startFrame.add(door);

    const divider = new THREE.Mesh(dividerGeo, steelMat);
    divider.position.set(pitSign * 29.65, 3.0, lz + 6.0);
    startFrame.add(divider);

    if (bayIdx === PLAYER_PIT_BAY_INDEX) {
      const garageSignMesh = new THREE.Mesh(fasciaGeo, garageSignMat);
      garageSignMesh.rotation.y = pitSign === -1 ? Math.PI / 2 : -Math.PI / 2;
      garageSignMesh.position.set(pitSign * 29.52, 4.15, lz);
      startFrame.add(garageSignMesh);
    } else {
      const cfg = RIVAL_CONFIGS[bayIdx];
      const { texture: rTex } = createGarageSignTexture(
        cfg.name.replace(/\s*#\d+$/, ''),
        cfg.number,
        cfg.color,
        cfg.accent,
        maxAnisotropy
      );
      track(rTex);
      const rSignMat = track(
        new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.36, metalness: 0.12 })
      );
      const rSignMesh = new THREE.Mesh(fasciaGeo, rSignMat);
      rSignMesh.rotation.y = pitSign === -1 ? Math.PI / 2 : -Math.PI / 2;
      rSignMesh.position.set(pitSign * 29.52, 4.15, lz);
      startFrame.add(rSignMesh);

      const rStripe = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.4, 0.55, 11.4)),
        track(new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.35 }))
      );
      rStripe.position.set(pitSign * 29.6, 5.6, lz);
      startFrame.add(rStripe);

      // Tall overhead bay beacon that flashes bright above the garage roof when this rival pits
      const rBeaconMat = track(
        new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.color,
          emissiveIntensity: 0.2,
          roughness: 0.25,
        })
      );
      rivalPitBeaconMats.push(rBeaconMat);
      const rPost = new THREE.Mesh(rivalBeaconPostGeo, steelMat);
      rPost.position.set(pitSign * 28.9, 4.1, lz - 4.2);
      startFrame.add(rPost);
      const rBulb = new THREE.Mesh(rivalBeaconBulbGeo, rBeaconMat);
      rBulb.position.set(pitSign * 28.9, 7.25, lz - 4.2);
      startFrame.add(rBulb);
    }
  }

  // Main Grandstand opposite the pit lane (only if clear enough on custom tracks)
  let showStand = true;
  if (isCustom) {
    for (const sz of [30, 78, 126]) {
      const standWp = localToWorldXZ(standSign * 31, sz);
      for (let i = 0; i < samplePoints.length; i += 2) {
        const t = i / Math.max(1, samplePoints.length - 1);
        if (t < 0.19 || t > 0.86) continue;
        const sp = samplePoints[i];
        if (Math.hypot(standWp.x - sp.x, standWp.z - sp.z) < 32) {
          showStand = false;
          break;
        }
      }
      if (!showStand) break;
    }
  }
  if (showStand) {
    const standLen = 124;
    const standZ = 78;
    const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(14, 2.2, standLen)), concreteMat);
    standBase.position.set(standSign * 31, 1.1, standZ);
    standBase.castShadow = true;
    startFrame.add(standBase);
    const standWp = localToWorldXZ(standSign * 31, standZ);
    obstacles.push({
      kind: 'obb',
      label: 'Stadium grandstand',
      cx: standWp.x,
      cz: standWp.z,
      halfW: 7.0,
      halfD: standLen / 2,
      angle: startAngle,
    });
    const tierColors = [initPrimary, '#f8fafc', '#1e293b', initPrimary];
    for (let i = 0; i < 4; i++) {
      const tier = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.2, 1.4, standLen)),
        track(new THREE.MeshStandardMaterial({ color: tierColors[i], roughness: 0.75 }))
      );
      tier.position.set(standSign * (26 + i * 3.1), 2.6 + i * 1.4, standZ);
      tier.castShadow = true;
      tier.receiveShadow = true;
      startFrame.add(tier);
    }
    const standCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.5, standLen + 4)), roofMat);
    standCanopy.position.set(standSign * 32, 9.8, standZ);
    standCanopy.rotation.z = -standSign * 0.14;
    standCanopy.castShadow = true;
    startFrame.add(standCanopy);
  }

  // Compute dynamic DRS Zone directly on the spline (back straight on Normal Track, longest straight on custom)
  let drsMidT = 0.56;
  let drsStartT = 0.46;
  let drsEndT = 0.66;

  if (isCustom) {
    let bestStraightScore = -Infinity;
    let bestT = 0.55;
    for (let t = 0.24; t <= 0.82; t += 0.015) {
      const ta = curve.getTangentAt((t - 0.05 + 1) % 1).normalize();
      const tb = curve.getTangentAt((t + 0.05) % 1).normalize();
      const score = ta.dot(tb);
      if (score > bestStraightScore) {
        bestStraightScore = score;
        bestT = t;
      }
    }
    drsMidT = bestT;
    drsStartT = Math.max(0.2, bestT - 0.08);
    drsEndT = Math.min(0.88, bestT + 0.08);
  }

  const drsMidPt = curve.getPointAt(drsMidT);
  const drsMidTan = curve.getTangentAt(drsMidT).normalize();
  const drsLineX = drsMidPt.x;
  const drsLineZ = drsMidPt.z;
  const drsLineAngle = Math.atan2(drsMidTan.x, drsMidTan.z);

  const drsLineMat = track(
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.65,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const drsBoardTex = track(createDrsBoardTexture(maxAnisotropy));
  const drsBoardMat = track(
    new THREE.MeshStandardMaterial({
      map: drsBoardTex,
      roughness: 0.32,
      metalness: 0.12,
    })
  );
  const drsFrameMat = track(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.35 })
  );
  const drsGantry = new THREE.Group();
  drsGantry.position.set(drsLineX, 0, drsLineZ);
  drsGantry.rotation.y = drsLineAngle;

  const drsLine = new THREE.Mesh(
    track(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 1.98, 2.8)),
    drsLineMat
  );
  drsLine.rotation.x = -Math.PI / 2;
  drsLine.position.y = 0.048;
  drsGantry.add(drsLine);

  // Full-width gantry pillars & footings anchored solidly beside the wider kerbs
  const pillarGeo = track(new THREE.BoxGeometry(0.95, 8.2, 0.95));
  const footGeo = track(new THREE.BoxGeometry(1.7, 0.45, 1.7));
  for (const sx of [-17.0, 17.0]) {
    const p = new THREE.Mesh(pillarGeo, steelMat);
    p.position.set(sx, 4.1, 0);
    p.castShadow = true;
    drsGantry.add(p);

    const foot = new THREE.Mesh(footGeo, concreteMat);
    foot.position.set(sx, 0.225, 0);
    drsGantry.add(foot);

    const dpx = drsLineX + sx * Math.cos(drsLineAngle);
    const dpz = drsLineZ - sx * Math.sin(drsLineAngle);
    obstacles.push({ kind: 'circle', label: 'DRS gantry pillar', x: dpx, z: dpz, radius: 1.05 });
  }

  // Full-width horizontal crossbar connecting both pillars
  const drsBeam = new THREE.Mesh(track(new THREE.BoxGeometry(35.0, 0.85, 1.15)), steelMat);
  drsBeam.position.set(0, 7.9, 0);
  drsBeam.castShadow = true;
  drsGantry.add(drsBeam);

  // Wide centered banner housing mounted solidly beneath the crossbar
  const drsHousing = new THREE.Mesh(track(new THREE.BoxGeometry(26.0, 2.6, 0.52)), drsFrameMat);
  drsHousing.position.set(0, 6.75, 0);
  drsHousing.castShadow = true;
  drsGantry.add(drsHousing);

  // Thin emerald accent bar running across the bottom of the gantry banner
  const drsTrim = new THREE.Mesh(track(new THREE.BoxGeometry(26.2, 0.22, 0.58)), drsLineMat);
  drsTrim.position.set(0, 5.45, 0);
  drsGantry.add(drsTrim);

  // Dedicated front & back sign faces so "DRS ZONE" is never stretched on sides/top
  const drsFaceGeo = track(new THREE.PlaneGeometry(25.0, 2.3));
  const drsFaceBack = new THREE.Mesh(drsFaceGeo, drsBoardMat);
  drsFaceBack.position.set(0, 6.75, -0.28);
  drsFaceBack.rotation.y = Math.PI;
  drsGantry.add(drsFaceBack);

  const drsFaceFront = new THREE.Mesh(drsFaceGeo, drsBoardMat);
  drsFaceFront.position.set(0, 6.75, 0.28);
  drsGantry.add(drsFaceFront);

  root.add(drsGantry);

  // Convert local start/pit coordinates into world space for engine metadata
  const startLineWorld = localToWorldXZ(0, 12.2);
  const pitBoxWorld = localToWorldXZ(pitLocalX, PIT_BOX_POS.z);

  // Instanced trackside trees (safe distance from road, FULL 11-bay pit lane, & grandstand)
  const treeCount = 210;
  const trunkGeo = track(new THREE.CylinderGeometry(0.45, 0.7, 3.8, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#5b3f2b', roughness: 0.95 }));
  const canopyGeo = track(new THREE.ConeGeometry(3.1, 7.2, 8));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunks.castShadow = true;
  canopies.castShadow = true;

  const dummy = new THREE.Object3D();
  const treePalette = [
    new THREE.Color('#1f5c35'),
    new THREE.Color('#276b3e'),
    new THREE.Color('#2e7a44'),
    new THREE.Color('#356e35'),
  ];

  let placed = 0;
  let seed = isCustom ? 1337 : 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const padMinX = minX - 115;
  const padSpanX = maxX - minX + 230;
  const padMinZ = minZ - 115;
  const padSpanZ = maxZ - minZ + 230;

  const worldToLocalXZ = (wx: number, wz: number) => {
    const dx = wx - startPt.x;
    const dz = wz - startPt.z;
    return {
      x: dx * Math.cos(startAngle) - dz * Math.sin(startAngle),
      z: dx * Math.sin(startAngle) + dz * Math.cos(startAngle),
    };
  };

  let attempts = 0;
  while (placed < treeCount && attempts < 3000) {
    attempts++;
    const x = padMinX + rand() * padSpanX;
    const z = padMinZ + rand() * padSpanZ;

    // Exclude entire wider pit lane + garages + grandstand corridor along start straight
    const loc = worldToLocalXZ(x, z);
    if (loc.z > PIT_LANE_START_Z - 18 && loc.z < PIT_LANE_END_Z + 18 && Math.abs(loc.x) < 58) {
      continue;
    }

    let minDistSq = Infinity;
    for (let i = 0; i < samplePoints.length; i += 4) {
      const sp = samplePoints[i];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDistSq) minDistSq = d2;
    }
    if (minDistSq < 30 * 30) continue;

    const s = 0.85 + rand() * 0.65;
    dummy.position.set(x, 1.9 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = rand() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, 5.8 * s, z);
    dummy.scale.set(s, s * (0.9 + rand() * 0.28), s);
    dummy.updateMatrix();
    canopies.setMatrixAt(placed, dummy.matrix);
    canopies.setColorAt(placed, treePalette[Math.floor(rand() * treePalette.length)]);
    obstacles.push({ kind: 'circle', label: 'Tree', x, z, radius: 1.05 * s });
    placed++;
  }
  trunks.count = placed;
  canopies.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  root.add(trunks, canopies);

  // Instanced trackside apex bollards around outer corners (clear of wider track & entire pit lane)
  const bollardGeo = track(new THREE.CylinderGeometry(0.28, 0.34, 0.95, 8));
  const bollardMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }));
  const bollardCount = 90;
  const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < bollardCount; i++) {
    const t = i / bollardCount;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const side = i % 2 === 0 ? 1 : -1;
    const px = pt.x + right.x * side * 18.2;
    const pz = pt.z + right.z * side * 18.2;
    const loc = worldToLocalXZ(px, pz);
    if (loc.z > PIT_LANE_START_Z - 12 && loc.z < PIT_LANE_END_Z + 12 && Math.abs(loc.x) < 48) {
      dummy.position.set(0, -10, 0);
      dummy.scale.set(0.01, 0.01, 0.01);
    } else {
      dummy.position.set(px, 0.47, pz);
      dummy.scale.set(1, 1, 1);
      obstacles.push({ kind: 'circle', label: 'Bollard', x: px, z: pz, radius: 0.42 });
    }
    dummy.updateMatrix();
    bollards.setMatrixAt(i, dummy.matrix);
  }
  bollards.instanceMatrix.needsUpdate = true;
  bollards.computeBoundingSphere();
  root.add(bollards);

  const meta: TrackMeta = {
    isCustom,
    startX: startPt.x,
    startZ: startPt.z,
    startAngle,
    startT: 0,
    startLineX: startLineWorld.x,
    startLineZ: startLineWorld.z,
    pitBoxX: pitBoxWorld.x,
    pitBoxZ: pitBoxWorld.z,
    pitBoxAngle: startAngle,
    pitBoxT: 0.02,
    pitSide,
    pitLocalX,
    pitLaneStartZ: PIT_LANE_START_Z,
    pitLaneEndZ: PIT_LANE_END_Z,
    pitBays,
    drsStartT,
    drsEndT,
    drsLineX,
    drsLineZ,
    drsLineAngle,
    lengthMeters,
    bounds: { minX, maxX, minZ, maxZ },
    obstacles,
  };

  return {
    root,
    curve,
    meta,
    startLightMats,
    drsLineMat,
    pitBeaconMat,
    rivalPitBeaconMats,
    samplePoints,
    updateGarageSign: (teamName: string, teamNumber: string, primaryColor: string, accentColor: string) => {
      stripeMat.color.set(primaryColor);
      drawGarageSign(garageSignCanvas, teamName, teamNumber, primaryColor, accentColor);
      garageSignTex.needsUpdate = true;
    },
    applyWeather: (weather: WeatherId) => {
      const nextCfg = WEATHER_CONFIGS[weather];
      const nextAsphalt = createAsphaltTexture(maxAnisotropy, weather);
      roadMat.map = nextAsphalt;
      roadMat.roughness = nextCfg.roadRoughness;
      roadMat.metalness = nextCfg.roadMetalness;
      roadMat.envMapIntensity = nextCfg.wetSheen ? 1.55 : 0.9;
      roadMat.needsUpdate = true;
      asphaltTex.dispose();
      asphaltTex = nextAsphalt;

      pitTarmacMat.color.set(nextCfg.pitColor);
      pitTarmacMat.roughness = nextCfg.wetSheen ? 0.34 : 0.9;
      pitTarmacMat.metalness = nextCfg.wetSheen ? 0.2 : 0.04;
    },
    dispose: () => {
      scene.remove(root);
      asphaltTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface WeatherParticlesRig {
  setMode: (mode: 'none' | 'rain' | 'snow' | 'dust') => void;
  update: (dt: number, anchorX: number, anchorZ: number) => void;
  dispose: () => void;
}

export function createWeatherParticles(scene: THREE.Scene): WeatherParticlesRig {
  const count = 900;
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count);
  const spreadX = 110;
  const spreadZ = 110;
  const maxHeight = 48;

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = Math.random() * maxHeight;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spreadZ;
    velocities[i] = 0.75 + Math.random() * 0.6;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: '#cbd5e1',
    size: 0.32,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  let mode: 'none' | 'rain' | 'snow' | 'dust' = 'none';
  let elapsed = 0;

  return {
    setMode: (nextMode) => {
      mode = nextMode;
      if (mode === 'none') {
        points.visible = false;
        return;
      }
      points.visible = true;
      if (mode === 'rain') {
        mat.color.set('#cde3ff');
        mat.size = 0.28;
        mat.opacity = 0.68;
      } else if (mode === 'snow') {
        mat.color.set('#f8fbff');
        mat.size = 0.52;
        mat.opacity = 0.92;
      } else {
        // hot dust motes
        mat.color.set('#f8d58d');
        mat.size = 0.28;
        mat.opacity = 0.4;
      }
    },
    update: (dt, anchorX, anchorZ) => {
      if (mode === 'none') return;
      elapsed += dt;
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const ix = i * 3;
        const v = velocities[i];
        if (mode === 'rain') {
          arr[ix + 1] -= 42 * v * dt;
          arr[ix] -= 3.5 * dt;
        } else if (mode === 'snow') {
          arr[ix + 1] -= 5.8 * v * dt;
          arr[ix] += Math.sin(elapsed * 1.4 + i) * 1.6 * dt;
          arr[ix + 2] += Math.cos(elapsed * 1.1 + i * 0.7) * 1.2 * dt;
        } else {
          // heat shimmer dust drifting softly upward/sideways
          arr[ix] += 2.2 * v * dt;
          arr[ix + 1] += Math.sin(elapsed * 0.9 + i) * 0.8 * dt;
        }
        if (arr[ix + 1] < 0) {
          arr[ix + 1] = maxHeight;
          arr[ix] = anchorX + (Math.random() - 0.5) * spreadX;
          arr[ix + 2] = anchorZ + (Math.random() - 0.5) * spreadZ;
        }
        if (arr[ix] - anchorX > spreadX * 0.5) arr[ix] -= spreadX;
        if (arr[ix] - anchorX < -spreadX * 0.5) arr[ix] += spreadX;
        if (arr[ix + 2] - anchorZ > spreadZ * 0.5) arr[ix + 2] -= spreadZ;
        if (arr[ix + 2] - anchorZ < -spreadZ * 0.5) arr[ix + 2] += spreadZ;
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface PodiumDriverEntry {
  name: string;
  color: string;
  accent?: string;
  position: 1 | 2 | 3;
  isPlayer: boolean;
}

export interface PodiumStageRig {
  root: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function buildTrophyMesh(
  metalColor: string,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const metalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: metalColor,
      metalness: 0.95,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const baseMat = track(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4, metalness: 0.2 }));

  // Wooden/marble pedestal base
  const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 16)), baseMat);
  ped.position.y = 0.06;
  g.add(ped);

  // Sculpted Lathe cup profile
  const pts = [
    new THREE.Vector2(0.0, 0.12),
    new THREE.Vector2(0.13, 0.12),
    new THREE.Vector2(0.09, 0.19),
    new THREE.Vector2(0.045, 0.28),
    new THREE.Vector2(0.065, 0.34),
    new THREE.Vector2(0.16, 0.42),
    new THREE.Vector2(0.22, 0.62),
    new THREE.Vector2(0.24, 0.72),
    new THREE.Vector2(0.2, 0.72),
    new THREE.Vector2(0.17, 0.56),
    new THREE.Vector2(0.0, 0.42),
  ];
  const cup = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 20)), metalMat);
  cup.castShadow = true;
  g.add(cup);

  // Twin curved handles
  const handleGeo = track(new THREE.TorusGeometry(0.11, 0.018, 8, 16, Math.PI * 1.15));
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(handleGeo, metalMat);
    h.position.set(side * 0.2, 0.57, 0);
    h.rotation.z = side > 0 ? -Math.PI * 0.56 : Math.PI * 0.44;
    g.add(h);
  }
  return g;
}

export function createPodiumStage(
  scene: THREE.Scene,
  maxAnisotropy: number,
  entries: PodiumDriverEntry[]
): PodiumStageRig {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Grand stepped carpet platform
  const platformMat = track(new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.72, metalness: 0.15 }));
  const carpetMat = track(new THREE.MeshStandardMaterial({ color: '#8f1119', roughness: 0.9 }));
  const goldTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      metalness: 0.85,
      roughness: 0.22,
      emissive: '#92400e',
      emissiveIntensity: 0.25,
    })
  );

  const basePlatform = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.36, 9.2)), platformMat);
  basePlatform.position.set(0, 0.18, 0);
  basePlatform.receiveShadow = true;
  root.add(basePlatform);

  const carpet = new THREE.Mesh(track(new THREE.BoxGeometry(14.8, 0.04, 7.8)), carpetMat);
  carpet.position.set(0, 0.38, 0.2);
  carpet.receiveShadow = true;
  root.add(carpet);

  const frontLed = new THREE.Mesh(track(new THREE.BoxGeometry(16.05, 0.08, 0.12)), goldTrimMat);
  frontLed.position.set(0, 0.32, 4.62);
  root.add(frontLed);

  // Winner backdrop wall + team banner
  const winner = entries.find((e) => e.position === 1) ?? entries[0];
  const backdropTex = track(
    createPodiumBackdropTexture(
      winner?.name || 'CHAMPION',
      winner?.color || '#e10600',
      winner?.accent || '#facc15',
      maxAnisotropy
    )
  );
  const backdropWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(14.6, 5.6, 0.45)),
    track(new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.65, metalness: 0.2 }))
  );
  backdropWall.position.set(0, 3.16, -3.55);
  backdropWall.castShadow = true;
  root.add(backdropWall);

  const banner = new THREE.Mesh(
    track(new THREE.PlaneGeometry(13.8, 5.0)),
    track(new THREE.MeshStandardMaterial({ map: backdropTex, roughness: 0.45, metalness: 0.1 }))
  );
  banner.position.set(0, 3.18, -3.3);
  root.add(banner);

  // Truss pillars & celebratory warm spotlight bar
  const trussMat = track(new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.72, roughness: 0.32 }));
  for (const sx of [-7.2, 7.2]) {
    const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 7.2, 0.45)), trussMat);
    post.position.set(sx, 3.6, -2.9);
    post.castShadow = true;
    root.add(post);
  }
  const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(15.2, 0.42, 0.42)), trussMat);
  topBar.position.set(0, 7.05, -2.9);
  root.add(topBar);

  const lampMat = track(
    new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde68a', emissiveIntensity: 2.0 })
  );
  const lampGeo = track(new THREE.SphereGeometry(0.24, 12, 10));
  for (let i = -3; i <= 3; i++) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(i * 2.0, 6.75, -2.7);
    root.add(lamp);
  }

  // Dedicated warm celebratory spotlight on the podium
  const podiumSpot = new THREE.PointLight('#ffe8a3', 38, 28, 1.35);
  podiumSpot.position.set(0, 6.2, 2.4);
  root.add(podiumSpot);

  // P1 (center), P2 (left), P3 (right) tiered podium blocks + drivers + trophies + champagne!
  const stepSpecs: {
    place: 1 | 2 | 3;
    x: number;
    height: number;
    accent: string;
    trophyColor: string;
  }[] = [
    { place: 1, x: 0, height: 2.15, accent: '#facc15', trophyColor: '#f5b82e' },
    { place: 2, x: -3.45, height: 1.45, accent: '#e2e8f0', trophyColor: '#d1d5db' },
    { place: 3, x: 3.45, height: 1.0, accent: '#d97706', trophyColor: '#cd7f32' },
  ];

  interface AnimatedDriver {
    group: THREE.Group;
    rightArmPivot: THREE.Group;
    leftArmPivot: THREE.Group;
    baseY: number;
    sprayOrigin: THREE.Vector3;
    phase: number;
  }

  const animatedDrivers: AnimatedDriver[] = [];
  const darkMat = track(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 }));
  const bootMat = track(new THREE.MeshStandardMaterial({ color: '#0b0e14', roughness: 0.5 }));
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0b101b',
      metalness: 0.85,
      roughness: 0.1,
      clearcoat: 1.0,
    })
  );
  const bottleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#14532d',
      metalness: 0.15,
      roughness: 0.18,
      clearcoat: 1.0,
    })
  );
  const foilMat = track(new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.9, roughness: 0.2 }));

  stepSpecs.forEach((spec, idx) => {
    const entry = entries.find((e) => e.position === spec.place);
    const blockTex = track(createPodiumNumberTexture(spec.place, spec.accent, maxAnisotropy));

    const blockMat = track(new THREE.MeshStandardMaterial({ color: '#181e29', roughness: 0.52, metalness: 0.25 }));
    const block = new THREE.Mesh(track(new THREE.BoxGeometry(2.85, spec.height, 2.35)), blockMat);
    block.position.set(spec.x, 0.36 + spec.height / 2, 0.15);
    block.castShadow = true;
    block.receiveShadow = true;
    root.add(block);

    const trim = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.92, 0.1, 2.42)),
      track(new THREE.MeshStandardMaterial({ color: spec.accent, metalness: 0.82, roughness: 0.22 }))
    );
    trim.position.set(spec.x, 0.36 + spec.height - 0.05, 0.15);
    root.add(trim);

    const plaque = new THREE.Mesh(
      track(new THREE.PlaneGeometry(Math.min(1.65, spec.height * 0.92), Math.min(1.65, spec.height * 0.92))),
      track(new THREE.MeshStandardMaterial({ map: blockTex, roughness: 0.35, metalness: 0.1 }))
    );
    plaque.position.set(spec.x, 0.36 + spec.height / 2, 1.34);
    root.add(plaque);

    if (!entry) return;

    // Driver composite figure grounded flush on top of their podium block
    const suitMat = track(new THREE.MeshStandardMaterial({ color: entry.color, roughness: 0.55, metalness: 0.1 }));
    const stripeMat = track(
      new THREE.MeshStandardMaterial({ color: entry.accent || '#f8fafc', roughness: 0.45, metalness: 0.2 })
    );
    const helmetMat = track(
      new THREE.MeshPhysicalMaterial({
        color: entry.isPlayer ? '#f8fafc' : entry.color,
        metalness: 0.25,
        roughness: 0.18,
        clearcoat: 1.0,
      })
    );

    const driver = new THREE.Group();
    const baseY = 0.36 + spec.height;
    driver.position.set(spec.x, baseY, 0.15);

    // Legs & boots
    for (const sx of [-0.18, 0.18]) {
      const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.12, 0.32)), bootMat);
      boot.position.set(sx, 0.06, 0.05);
      driver.add(boot);

      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.09, 0.78, 12)), suitMat);
      leg.position.set(sx, 0.5, 0);
      leg.castShadow = true;
      driver.add(leg);
    }

    // Torso & belt & chest livery band
    const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.74, 0.34)), suitMat);
    torso.position.set(0, 1.24, 0);
    torso.castShadow = true;
    driver.add(torso);

    const chestBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.18, 0.36)), stripeMat);
    chestBand.position.set(0, 1.38, 0);
    driver.add(chestBand);

    const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.08, 0.36)), darkMat);
    belt.position.set(0, 0.9, 0);
    driver.add(belt);

    // Helmet + reflective visor
    const helmet = new THREE.Mesh(track(new THREE.SphereGeometry(0.26, 20, 16)), helmetMat);
    helmet.position.set(0, 1.88, 0.02);
    helmet.castShadow = true;
    driver.add(helmet);

    const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.14, 0.14)), visorMat);
    visor.position.set(0, 1.88, 0.22);
    driver.add(visor);

    // RIGHT ARM — Holding the Gold / Silver / Bronze Trophy Award UP in celebration!
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(-0.4, 1.52, 0.04);
    const rArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.075, 0.66, 10)), suitMat);
    rArm.position.set(-0.08, 0.32, 0.1);
    rArm.rotation.z = 0.22;
    rArm.rotation.x = 0.28;
    rightArmPivot.add(rArm);

    const rGlove = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 10, 8)), bootMat);
    rGlove.position.set(-0.15, 0.64, 0.18);
    rightArmPivot.add(rGlove);

    const trophy = buildTrophyMesh(spec.trophyColor, track);
    trophy.position.set(-0.15, 0.66, 0.18);
    trophy.scale.setScalar(spec.place === 1 ? 1.15 : 0.96);
    rightArmPivot.add(trophy);
    driver.add(rightArmPivot);

    // LEFT ARM — Holding Champagne Bottle tilted out spraying fizzy foam!
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(0.4, 1.44, 0.12);
    const lArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 10)), suitMat);
    lArm.position.set(0.14, 0.14, 0.18);
    lArm.rotation.z = -0.45;
    lArm.rotation.x = 0.85;
    leftArmPivot.add(lArm);

    const bottleGroup = new THREE.Group();
    bottleGroup.position.set(0.28, 0.28, 0.4);
    bottleGroup.rotation.x = 0.95;
    bottleGroup.rotation.z = -0.25;
    const body = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.09, 0.34, 12)), bottleMat);
    bottleGroup.add(body);
    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.082, 0.2, 12)), bottleMat);
    neck.position.y = 0.26;
    bottleGroup.add(neck);
    const foil = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.044, 0.1, 12)), foilMat);
    foil.position.y = 0.34;
    bottleGroup.add(foil);
    leftArmPivot.add(bottleGroup);
    driver.add(leftArmPivot);

    root.add(driver);
    animatedDrivers.push({
      group: driver,
      rightArmPivot,
      leftArmPivot,
      baseY,
      sprayOrigin: new THREE.Vector3(spec.x + 0.72, baseY + 1.88, 0.92),
      phase: idx * 2.1,
    });
  });

  // Animated Champagne Spray Foam Particles arcing from each driver's bottle!
  const foamPerDriver = 140;
  const foamTotal = Math.max(1, animatedDrivers.length) * foamPerDriver;
  const foamPos = new Float32Array(foamTotal * 3);
  const foamVel = new Float32Array(foamTotal * 3);
  const foamAge = new Float32Array(foamTotal);
  const foamLife = new Float32Array(foamTotal);

  const resetFoamParticle = (idx: number, origin: THREE.Vector3, driverIdx: number) => {
    const p = idx * 3;
    foamPos[p] = origin.x;
    foamPos[p + 1] = origin.y;
    foamPos[p + 2] = origin.z;
    const spread = 0.95;
    const dirX = driverIdx === 1 ? -0.9 : driverIdx === 2 ? 0.9 : (Math.random() - 0.5) * 1.4;
    foamVel[p] = dirX + (Math.random() - 0.5) * spread;
    foamVel[p + 1] = 3.6 + Math.random() * 2.8;
    foamVel[p + 2] = 2.6 + Math.random() * 2.2;
    foamAge[idx] = Math.random() * 0.6;
    foamLife[idx] = 0.85 + Math.random() * 0.75;
  };

  animatedDrivers.forEach((ad, dIdx) => {
    for (let i = 0; i < foamPerDriver; i++) {
      const idx = dIdx * foamPerDriver + i;
      resetFoamParticle(idx, ad.sprayOrigin, dIdx);
      // Stagger initial positions along arc so spray looks alive on frame 1
      const t = Math.random() * 0.9;
      const p = idx * 3;
      foamPos[p] += foamVel[p] * t;
      foamPos[p + 1] += foamVel[p + 1] * t - 0.5 * 6.8 * t * t;
      foamPos[p + 2] += foamVel[p + 2] * t;
      foamAge[idx] = t;
    }
  });

  const foamGeo = track(new THREE.BufferGeometry());
  foamGeo.setAttribute('position', new THREE.BufferAttribute(foamPos, 3));
  const foamMat = track(
    new THREE.PointsMaterial({
      color: '#fffdf2',
      size: 0.22,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  const foamPoints = new THREE.Points(foamGeo, foamMat);
  foamPoints.frustumCulled = false;
  root.add(foamPoints);

  // Celebratory falling confetti across the stage
  const confettiCount = 260;
  const confPos = new Float32Array(confettiCount * 3);
  const confCol = new Float32Array(confettiCount * 3);
  const confPalette = [
    new THREE.Color('#facc15'),
    new THREE.Color('#f8fafc'),
    new THREE.Color('#e10600'),
    new THREE.Color('#38bdf8'),
    new THREE.Color('#fb923c'),
  ];
  for (let i = 0; i < confettiCount; i++) {
    confPos[i * 3] = (Math.random() - 0.5) * 15;
    confPos[i * 3 + 1] = 1.0 + Math.random() * 8.0;
    confPos[i * 3 + 2] = (Math.random() - 0.5) * 8.5;
    const c = confPalette[i % confPalette.length];
    confCol[i * 3] = c.r;
    confCol[i * 3 + 1] = c.g;
    confCol[i * 3 + 2] = c.b;
  }
  const confGeo = track(new THREE.BufferGeometry());
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confMat = track(
    new THREE.PointsMaterial({
      size: 0.26,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  const confPoints = new THREE.Points(confGeo, confMat);
  confPoints.frustumCulled = false;
  root.add(confPoints);

  return {
    root,
    update: (dt: number, elapsed: number) => {
      // Drivers cheer: bounce slightly, raise trophy in right hand, shake champagne bottle!
      animatedDrivers.forEach((ad, dIdx) => {
        ad.group.position.y = ad.baseY + Math.abs(Math.sin(elapsed * 3.1 + ad.phase)) * 0.08;
        ad.rightArmPivot.rotation.x = -0.18 + Math.sin(elapsed * 3.8 + ad.phase) * 0.16;
        ad.rightArmPivot.rotation.z = Math.sin(elapsed * 2.2 + ad.phase) * 0.08;
        ad.leftArmPivot.rotation.x = Math.sin(elapsed * 7.5 + ad.phase) * 0.14;
        ad.leftArmPivot.rotation.y = Math.sin(elapsed * 1.9 + ad.phase) * 0.26;

        // Update champagne particles belonging to this driver
        const posArr = (foamGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
        for (let i = 0; i < foamPerDriver; i++) {
          const idx = dIdx * foamPerDriver + i;
          foamAge[idx] += dt;
          if (foamAge[idx] >= foamLife[idx]) {
            resetFoamParticle(idx, ad.sprayOrigin, dIdx);
          } else {
            const p = idx * 3;
            foamVel[p + 1] -= 6.8 * dt;
            posArr[p] += foamVel[p] * dt;
            posArr[p + 1] += foamVel[p + 1] * dt;
            posArr[p + 2] += foamVel[p + 2] * dt;
          }
        }
      });
      (foamGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

      // Confetti gently drifts down
      const cArr = (confGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < confettiCount; i++) {
        const ix = i * 3;
        cArr[ix + 1] -= (1.1 + (i % 4) * 0.2) * dt;
        cArr[ix] += Math.sin(elapsed * 1.6 + i) * 0.65 * dt;
        if (cArr[ix + 1] < 0.45) {
          cArr[ix + 1] = 8.8;
          cArr[ix] = (Math.random() - 0.5) * 15;
        }
      }
      (confGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

      // Gentle spotlight shimmer
      podiumSpot.intensity = 36 + Math.sin(elapsed * 4.2) * 5;
    },
    dispose: () => {
      scene.remove(root);
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface DriverExitRig {
  root: THREE.Group;
  update: (t: number, carX: number, carZ: number, carAngle: number) => 'climbing' | 'standing' | 'walking';
  dispose: () => void;
}

export function createDriverExitRig(
  scene: THREE.Scene,
  primaryColor: string,
  accentColor: string
): DriverExitRig {
  const root = new THREE.Group();
  scene.add(root);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const suitMat = track(new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.55, metalness: 0.1 }));
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: accentColor || '#f8fafc', roughness: 0.45, metalness: 0.2 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 }));
  const bootMat = track(new THREE.MeshStandardMaterial({ color: '#0b0e14', roughness: 0.5 }));
  const helmetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      metalness: 0.25,
      roughness: 0.18,
      clearcoat: 1.0,
    })
  );
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0b101b',
      metalness: 0.85,
      roughness: 0.1,
      clearcoat: 1.0,
    })
  );

  const body = new THREE.Group();
  root.add(body);

  // Articulated legs pivoted at hip (y = 0.88)
  const makeLeg = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.88, 0);
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.088, 0.76, 12)), suitMat);
    leg.position.set(0, -0.38, 0);
    leg.castShadow = true;
    pivot.add(leg);
    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.12, 0.32)), bootMat);
    boot.position.set(0, -0.82, 0.06);
    pivot.add(boot);
    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(0.17);
  const rightLeg = makeLeg(-0.17);

  // Torso, belt & chest livery stripe
  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.72, 0.34)), suitMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  body.add(torso);

  const chestBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.18, 0.36)), stripeMat);
  chestBand.position.set(0, 1.38, 0);
  body.add(chestBand);

  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.08, 0.36)), darkMat);
  belt.position.set(0, 0.9, 0);
  body.add(belt);

  // Helmet + reflective visor
  const helmet = new THREE.Mesh(track(new THREE.SphereGeometry(0.25, 20, 16)), helmetMat);
  helmet.position.set(0, 1.88, 0.02);
  helmet.castShadow = true;
  body.add(helmet);

  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.13, 0.14)), visorMat);
  visor.position.set(0, 1.88, 0.21);
  body.add(visor);

  // Articulated arms pivoted at shoulders (y = 1.5)
  const makeArm = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.5, 0);
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.082, 0.072, 0.62, 10)), suitMat);
    arm.position.set(0, -0.3, 0);
    arm.castShadow = true;
    pivot.add(arm);
    const glove = new THREE.Mesh(track(new THREE.SphereGeometry(0.088, 10, 8)), bootMat);
    glove.position.set(0, -0.62, 0);
    pivot.add(glove);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(0.39);
  const rightArm = makeArm(-0.39);

  const smoothstep = (a: number, b: number, x: number): number => {
    const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };

  return {
    root,
    update: (t: number, carX: number, carZ: number, carAngle: number) => {
      const sinA = Math.sin(carAngle);
      const cosA = Math.cos(carAngle);
      const setLocalPos = (lx: number, ly: number, lz: number) => {
        root.position.set(
          carX + lx * cosA + lz * sinA,
          ly,
          carZ - lx * sinA + lz * cosA
        );
      };

      if (t < 1.35) {
        // Stage 1: Climb straight up out of the F1 cockpit and hop over the sidepod onto the tarmac
        const riseP = smoothstep(0.0, 0.58, t);
        const hopP = smoothstep(0.55, 1.32, t);
        const lx = THREE.MathUtils.lerp(0, 1.95, hopP);
        const lz = THREE.MathUtils.lerp(-0.22, 0.12, hopP);
        const ly =
          t < 0.58
            ? THREE.MathUtils.lerp(-0.35, 1.05, riseP)
            : THREE.MathUtils.lerp(1.05, 0.0, hopP) + Math.sin(hopP * Math.PI) * 0.55;
        setLocalPos(lx, ly, lz);
        root.rotation.y = carAngle + THREE.MathUtils.lerp(0, Math.PI * 0.45, hopP);

        leftLeg.rotation.x = Math.sin(hopP * Math.PI) * 0.55;
        rightLeg.rotation.x = -Math.sin(hopP * Math.PI) * 0.35;
        leftArm.rotation.x = -0.85 * (1 - hopP * 0.4);
        rightArm.rotation.x = -0.85 * (1 - hopP * 0.4);
        leftArm.rotation.z = -0.18;
        rightArm.rotation.z = 0.18;
        return 'climbing';
      }

      if (t < 2.65) {
        // Stage 2: Stand tall right beside the stopped car & raise both fists in victory!
        const p = smoothstep(1.35, 1.85, t);
        const cheer = Math.sin((t - 1.35) * 6.5) * 0.08;
        setLocalPos(1.95, Math.max(0, cheer * 0.35), 0.12);
        root.rotation.y = carAngle + THREE.MathUtils.lerp(Math.PI * 0.45, Math.PI * 0.28, p);

        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 1, 0.25);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 1, 0.25);
        const raiseAngle = -2.45 * p;
        leftArm.rotation.x = raiseAngle + cheer;
        rightArm.rotation.x = raiseAngle - cheer;
        leftArm.rotation.z = -0.35 * p;
        rightArm.rotation.z = 0.35 * p;
        return 'standing';
      }

      // Stage 3: Walk away proudly toward the podium celebration!
      const walkT = t - 2.65;
      const dist = walkT * 2.55;
      const lx = 1.95 + Math.sin(0.32) * dist;
      const lz = 0.12 + Math.cos(0.32) * dist;
      const bob = Math.abs(Math.sin(walkT * 7.5)) * 0.06;
      setLocalPos(lx, bob, lz);
      root.rotation.y = carAngle + 0.32;

      const stride = Math.sin(walkT * 7.5);
      leftLeg.rotation.x = stride * 0.52;
      rightLeg.rotation.x = -stride * 0.52;
      // Keep right arm pumping up in triumph while left arm swings with stride
      rightArm.rotation.x = -2.1 + Math.sin(walkT * 6.5) * 0.22;
      rightArm.rotation.z = 0.28;
      leftArm.rotation.x = -stride * 0.4;
      leftArm.rotation.z = -0.14;
      return 'walking';
    },
    dispose: () => {
      scene.remove(root);
      disposables.forEach((d) => d.dispose());
    },
  };
}
