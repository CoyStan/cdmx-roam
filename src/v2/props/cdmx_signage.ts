// Metres, Y up. Each sign faces local +Z, towards approaching traffic.
import {
  BatchedMesh, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial, PlaneGeometry,
  ShaderMaterial, SRGBColorSpace, type Material,
} from "three";
import type { Game } from "../../core/types";
import { CAT, Kit } from "../../world/furniture-models";
import { furnitureMaterial } from "../../world/furniture-material";
import type { V2BuildContext } from "../types";

type Site = readonly [lat: number, lon: number, heading: number];
type Legend = readonly [route: string, destination: string, exit?: true];
type Portal = readonly [site: Site, span: number, front: Legend, reverse?: Legend];

// Portal centres and kerb offsets measured on the baked road graph. Reforma
// and Circuito Interior span both carriageways, each with its own approach.
const portals: Portal[] = [
  [[19.4279567, -99.1656342, -1.1094], 29.5, ["PASEO DE LA REFORMA", "CENTRO"], ["POLANCO", "PERIFÉRICO"]],
  [[19.3923985, -99.1730065, 2.8465], 12.2, ["INSURGENTES SUR", "C.U."]],
  [[19.4264802, -99.1516575, 1.8451], 12.2, ["AV. CHAPULTEPEC", "BOSQUE DE CHAPULTEPEC"]],
  [[19.4318038, -99.1412327, -.1422], 21.8, ["EJE CENTRAL", "BELLAS ARTES"]],
  [[19.4024232, -99.1619106, -1.2483], 12.2, ["VIADUCTO MIGUEL ALEMÁN", "AEROPUERTO"]],
  [[19.3579962, -99.1584612, -1.6323], 24.1, ["COYOACÁN", "DIV. DEL NORTE", true], ["CIRCUITO INTERIOR", "MIXCOAC"]],
];

const plaques: [Site, string, string][] = [
  [[19.4263098, -99.1701201, .4653], "PASEO DE LA REFORMA", "CUAUHTÉMOC"],
  [[19.4186612, -99.1570937, -2.9353], "AV. ÁLVARO OBREGÓN", "ROMA NORTE"],
  [[19.4110268, -99.1717453, 1.2472], "AV. ÁMSTERDAM", "HIPÓDROMO"],
  [[19.4314307, -99.1923046, -3.1377], "AV. PRESIDENTE MASARYK", "CHAPULTEPEC POLANCO"],
  [[19.4352868, -99.1346691, -.1286], "TACUBA", "CENTRO HISTÓRICO"],
  [[19.349369, -99.1691018, -3.171], "AV. FRANCISCO SOSA", "SANTA CATARINA"],
  [[19.3666681, -99.1814106, 1.2778], "AV. INSURGENTES SUR", "SAN JOSÉ INSURGENTES"],
  [[19.4210506, -99.1736593, -2.9158], "AV. CHAPULTEPEC", "ROMA NORTE"],
];
const topes: Site[] = [
  [19.4250297, -99.1698783, .4668], [19.4170167, -99.158911, 1.7705],
  [19.4080157, -99.1697313, .2245], [19.3947841, -99.1725598, 1.3306],
  [19.3569208, -99.1612177, -1.3706], [19.3501011, -99.1616765, -.2463],
  [19.4199271, -99.1589469, -2.8969], [19.4161625, -99.1595174, -2.9093],
];
const parking: Site[] = [
  [19.4249745, -99.167545, 2.0329], [19.4203942, -99.1633928, -1.3329],
  [19.4097053, -99.1757343, 2.4859], [19.4338329, -99.192294, 1.4725],
  [19.4365337, -99.1427925, 1.3721], [19.3931981, -99.1746941, 1.3452],
  [19.3617552, -99.1708297, 2.7259], [19.4109993, -99.1688757, -.7138],
];

const steel = 0xa5b4b9, iron = 0x47545c;
function gantry(span: number) {
  const k = new Kit(), bays = Math.ceil(span / 1.75);
  for (const x of [-span/2, span/2]) {
    k.box(x, .22, 0, .74, .7, .74, 0x9a9990)
      .box(x, .63, 0, .56, .14, .56, iron, CAT.METAL)
      .lathe(x, 0, [[.22, .7], [.16, 7.42], [0, 7.42]], 8, steel, CAT.METAL);
  }
  for (const y of [6.15, 7.25]) k.box(0, y, 0, span, .17, .32, steel, CAT.METAL);
  for (let i = 0; i < bays; i++) {
    const x = span*(i/bays - .5), y = i%2 ? 7.25 : 6.15;
    k.pipe([[x, y, 0], [x+span/bays, 13.4-y, 0]], .075, .075, 4, steel, CAT.METAL);
  }
  return k.geometry();
}

function backing(width: number, height: number, overhead = false) {
  const k = new Kit().box(0, 0, -.03, width, height, .06, steel, CAT.METAL);
  if (overhead) {
    for (const x of [-2.6, 0, 2.6]) {
      k.box(x, -1.17, .27, .075, .08, .8, iron, CAT.METAL)
        .box(x, -1.1, .64, .67, .15, .24, iron, CAT.METAL, 0, -.48)
        .box(x, -1.025, .59, .55, .035, .16, 0xfff5dd, CAT.WARM, 0, -.48);
    }
  }
  return k.geometry();
}

// One sRGB atlas. A small inset keeps neighbouring legends out of the mipmaps.
function signAtlas(mobile = false) {
  const W = 2048, H = 1536, scale = mobile ? 0.5 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const white = "#fffefa", black = "#101419";
  function lettering(text: string, size: number, x: number, y: number, width: number) {
    ctx.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
    ctx.fillText(text, x, y, width);
  }
  function tile(x: number, y: number, w: number, h: number, width: number, height: number,
                color: string, border: string, draw: () => void) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = border;
    ctx.lineWidth = h/32;
    ctx.beginPath();
    ctx.roundRect(h/14, h/14, w-h/7, h-h/7, h/16);
    ctx.stroke();
    draw();
    ctx.restore();
    const face = new PlaneGeometry(width, height);
    const uv = face.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (x+5+uv.getX(i)*(w-10))/W, 1-(y+h-5-uv.getY(i)*(h-10))/H);
    }
    return face;
  }

  let next = 0;
  function route([name, destination, exit]: Legend) {
    const i = next++;
    return tile(i%2*1024, Math.floor(i/2)*256, 1024, 256, 9.2, 2.3, "#00734b", white, () => {
      lettering(name, 82, 446, 83, 784);
      lettering(destination, 88, 446, 179, 784);
      ctx.translate(922, 128);
      if (exit) ctx.rotate(Math.PI/4);
      ctx.beginPath();
      ctx.moveTo(0, -77);
      for (const [x, y] of [[53,-16],[53,12],[15,-23],[15,74],[-15,74],[-15,-23],[-53,12],[-53,-16]])
        ctx.lineTo(x, y);
      ctx.fill();
    });
  }
  function plaque(name: string, district: string, i: number) {
    return tile(i%4*512, 1024+Math.floor(i/4)*128, 512, 128, 1.8, .45, white, black, () => {
      lettering(name, 55, 256, 48, 460);
      ctx.fillRect(24, 78, 464, 3);
      lettering("CDMX", 26, 68, 101, 84);
      lettering(district, 26, 312, 101, 329);
    });
  }
  const tope = tile(0, 1280, 256, 256, .87, .87, "#ffcc05", black, () => {
    // Counter-rotate the pictogram so the steel plate can hang on a corner.
    ctx.translate(128, 128);
    ctx.rotate(Math.PI/4);
    ctx.beginPath();
    ctx.moveTo(-100, -6);
    ctx.lineTo(-100, -22);
    ctx.lineTo(-71, -22);
    ctx.bezierCurveTo(-42, -89, 42, -89, 71, -22);
    ctx.lineTo(100, -22);
    ctx.lineTo(100, -6);
    ctx.fill();
    lettering("TOPE", 58, 0, 37, 155);
  });
  const estacionamiento = tile(256, 1280, 256, 256, .87, .87, "#0759ac", white, () => {
    lettering("E", 222, 128, 139, 179);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, route, plaque, tope, estacionamiento };
}

// Upload each indexed prototype once, including the repeated truss, posts and plates.
class Parts {
  private models = new Map<BufferGeometry, { matrix: Matrix4, base: Matrix4 }[]>();
  add(geometry: BufferGeometry, matrix: Matrix4, base = matrix) {
    if (!this.models.has(geometry)) this.models.set(geometry, []);
    this.models.get(geometry)!.push({ matrix, base });
  }
  build(name: string, material: Material) {
    let count = 0, vertices = 0, indices = 0;
    for (const [geometry, matrices] of this.models) {
      count += matrices.length;
      vertices += geometry.getAttribute("position").count;
      indices += geometry.getIndex()!.count;
    }
    const batch = new BatchedMesh(count, vertices, indices, material);
    const origins: number[] = [];
    batch.name = name;
    batch.sortObjects = false;
    for (const [geometry, matrices] of this.models) {
      const model = batch.addGeometry(geometry);
      for (const { matrix, base } of matrices) {
        const id = batch.addInstance(model);
        batch.setMatrixAt(id, matrix);
        origins[2*id] = base.elements[12];
        origins[2*id+1] = base.elements[14];
      }
      geometry.dispose();
    }
    this.models.clear();
    // Cull all parts against the same ground anchor, including reverse signs.
    function cull(x: number, z: number, radius: number) {
      let any = false;
      for (let i = 0; i < batch.instanceCount; i++) {
        const visible = (origins[2*i]-x)**2 + (origins[2*i+1]-z)**2 < radius*radius;
        batch.setVisibleAt(i, visible);
        any ||= visible;
      }
      batch.visible = any;
    }
    return { batch, cull };
  }
}

// Three small groups of jacarandas from the city bake. Static matrices carry
// the canopy positions and sizes. Only the clock and night uniform change.
const groves = [
  [[19.4272907, -99.1680864], [19.4266423, -99.168041], [19.4271555, -99.1670216], [19.4274851, -99.1669587]], // Ángel
  [[19.4185135, -99.1578357], [19.4188045, -99.1574476], [19.4189377, -99.1572064], [19.418772, -99.156965]], // Roma Norte
  [[19.4125189, -99.1698983], [19.4122879, -99.169615], [19.4125189, -99.1693859], [19.4122927, -99.1690525]], // Parque México
];

function jacarandas(context: V2BuildContext, night: { value: number }) {
  const time = { value: 0 }, geometry = new BufferGeometry();
  // Folded along the centre vein, with a narrower stem.
  geometry.setAttribute("position", new Float32BufferAttribute([
    0,-.55,0, -.32,.07,.12, -.23,.42,.08, 0,.48,0, .23,.42,.08, .32,.07,.12,
  ], 3));
  geometry.setIndex([0,1,3, 1,2,3, 0,3,5, 3,4,5]);
  const material = new ShaderMaterial({
    side: DoubleSide, uniforms: { time, night },
    vertexShader: `
      uniform float time, night;
      varying vec3 tint;
      void main() {
        float seed = float(gl_InstanceID) + 1.;
        float phase = seed * 2.39996;
        float fall = fract(seed * .618034 + time * (.045 + .024 * fract(seed * .317)));
        float sway = phase + time * 1.23;
        float tilt = phase + time * 1.7 + .7 * sin(sway);
        float yaw = .7 * time + phase;
        vec3 p = position * smoothstep(0., .09, min(fall, 1. - fall));
        p.yz = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p.yz;
        p.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * p.xz;
        vec3 at = (instanceMatrix * vec4(p, 1.)).xyz;
        at.x += 4. * fall + .63 * sin(sway) + 1.3 * sin(.33 * time);
        at.y += .28 + (1. - fall) * 8. + .14 * cos(sway * 1.6);
        at.z += .72 * cos(.8 * sway) + .7 * sin(.49 * time);
        tint = instanceColor * (1. - .72 * night) * (.88 + .2 * position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        gl_FragColor = vec4(tint, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const matrix = new Matrix4(), color = new Color();
  const meshes = groves.map(trees => {
    const mesh = new InstancedMesh(geometry, material, 160);
    mesh.name = "Jacaranda petals";
    const anchors = trees.map(([lat, lon]) => context.project(lat, lon));
    for (let i = 0; i < mesh.count; i++) {
      const tree = anchors[i%anchors.length], angle = i*2.4, radius = 8*Math.sqrt((i+.5)/mesh.count);
      const x = tree.x + radius*Math.cos(angle), z = tree.z + radius*Math.sin(angle);
      const size = .075 + .055*((i*37)%71)/71;
      mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, context.elevation(x, z), z));
      mesh.setColorAt(i, color.setHex([0xc298ff, 0x975ade, 0xd7acff, 0x996fe9, 0xb775ef][i%5]));
    }
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 11; // Include the wind and fall in the culling volume.
    return mesh;
  });
  return {
    time, meshes,
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createCdmxSignage(context: V2BuildContext) {
  const group = new Group(), night = { value: context.env.uNight.value };
  group.name = "CDMX signage and jacarandas";
  const atlas = signAtlas(context.game.quality.mobile), hardware = new Parts(), signs = new Parts();
  const frames = new Map<number, BufferGeometry>();
  const large = backing(9.2, 2.3, true), small = backing(.87, .87), street = backing(1.8, .45);
  const post = new Kit().box(0, 1.34, 0, .078, 2.84, .078, steel, CAT.METAL)
    .box(0, .12, 0, .16, .24, .16, iron, CAT.METAL).geometry();

  function placement([lat, lon, heading]: Site) {
    const { x, z } = context.project(lat, lon);
    return new Matrix4().makeRotationY(heading).setPosition(x, context.elevation(x, z), z);
  }
  function panel(base: Matrix4, back: BufferGeometry, face: BufferGeometry, local: Matrix4) {
    const matrix = base.clone().multiply(local);
    hardware.add(back, matrix, base);
    signs.add(face, matrix.clone().multiply(new Matrix4().makeTranslation(0, 0, .006)), base);
  }
  for (const [site, span, front, reverse] of portals) {
    const base = placement(site);
    if (!frames.has(span)) frames.set(span, gantry(span));
    hardware.add(frames.get(span)!, base);
    const offset = reverse ? (span - 2)/4 : 0;
    const board = new Matrix4().makeTranslation(offset, 6.7, .22);
    panel(base, large, atlas.route(front), board);
    if (reverse) panel(base, large, atlas.route(reverse), new Matrix4().makeRotationY(Math.PI).multiply(board));
  }
  function roadside(site: Site, back: BufferGeometry, face: BufferGeometry, angle = 0) {
    const base = placement(site);
    hardware.add(post, base);
    const at = new Matrix4().makeRotationZ(angle).setPosition(0, 2.62, .099);
    panel(base, back, face, at);
  }
  plaques.forEach(([site, name, district], i) => roadside(site, street, atlas.plaque(name, district, i)));
  for (const site of topes) roadside(site, small, atlas.tope, Math.PI/4);
  for (const site of parking) roadside(site, small, atlas.estacionamiento);

  const metal = furnitureMaterial(), compile = metal.onBeforeCompile;
  metal.onBeforeCompile = (shader, renderer) => {
    compile.call(metal, shader, renderer);
    shader.uniforms.uNight = night;
  };
  const enamel = context.dress(new MeshStandardMaterial({
    map: atlas.texture, emissiveMap: atlas.texture, emissive: 0xfff9ec, roughness: .56,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  const supports = hardware.build("CDMX sign supports", metal);
  const faces = signs.build("CDMX reflective signs", enamel);
  const petals = jacarandas(context, night);
  group.add(supports.batch, faces.batch, ...petals.meshes);
  context.game.scene.add(group);

  let cx = Infinity, cz = Infinity, radius = 0;
  function update(dt: number, nightFactor: number | Game = context.env.uNight.value) {
    night.value = typeof nightFactor === "number" ? MathUtils.clamp(nightFactor, 0, 1) : context.env.uNight.value;
    enamel.emissiveIntensity = .045 + .58*night.value;
    petals.time.value += dt;

    const { camera, quality } = context.game;
    const { x, z } = camera.position;
    if ((x-cx)**2 + (z-cz)**2 < 16 && radius === quality.propRadius) return;
    cx = x;
    cz = z;
    radius = quality.propRadius;
    supports.cull(x, z, radius);
    faces.cull(x, z, radius);
    for (const mesh of petals.meshes) {
      const sphere = mesh.boundingSphere!;
      mesh.visible = (sphere.center.x-x)**2 + (sphere.center.z-z)**2 < (sphere.radius+90)**2;
    }
  }

  update(0);
  return {
    name: "cdmxSignage", group, update,
    dispose() {
      group.removeFromParent();
      supports.batch.dispose();
      faces.batch.dispose();
      metal.dispose();
      enamel.dispose();
      atlas.texture.dispose();
      petals.dispose();
    },
  };
}
