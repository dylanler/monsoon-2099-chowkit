import * as T from 'three'
import { canvasMap, rgb, seeded, tint, transform, vec } from './assets'
import { Graphics } from './graphics'
import { worldVert } from './shaders'

export type Block = { x: number; z: number; w: number; d: number }
type Batch = { geo: T.BufferGeometry; mat: T.Material; locations: T.Matrix4[]; colors: T.Color[] }
const pink = '#ff1258',
  aqua = '#18efff',
  gold = '#ff942a'
const pi = Math.PI
const rand = seeded(2099)
const plane = new T.PlaneGeometry()
const basicVert = /* glsl */ `
varying vec2 vUv;
varying vec3 wp;
void main(){
  vUv=uv;
  vec4 pos=vec4(position,1.);
  #ifdef USE_INSTANCING
   pos=instanceMatrix*pos;
  #endif
  wp=(modelMatrix*pos).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
export class Street {
  blocks: Block[] = []
  private cullers: Array<(p: T.Vector3, d: T.Vector3, limit: number, high: boolean) => void> = []
  private batches = new Map<string, Batch>()
  private glowData: number[][] = []
  private signs = new Map<string, T.ShaderMaterial>()
  private fire: T.Mesh[] = []
  private strike: T.Mesh
  private embers: T.Points
  private cityGlow: T.InstancedMesh
  constructor(private gfx: Graphics) {
    this.buildCity()
    this.buildSkyline()
    this.buildTraffic()
    for (const [key, b] of this.batches) {
      const mesh = new T.InstancedMesh(b.geo, b.mat, b.locations.length)
      b.locations.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        if (b.colors[i]) mesh.setColorAt(i, b.colors[i])
      })
      if (b.mat === gfx.cityMat) {
        mesh.receiveShadow = true
        mesh.castShadow = key !== 'blocks1' && !key.startsWith('cylinder')
      }
      if (gfx.assets[key]) {
        const house = key.startsWith('shophouse')
        const margin = house ? 9 : key === 'rapidkl' ? 6 : 3
        mesh.frustumCulled = false
        const pos = vec()
        this.cullers.push((cam, dir, limit, high) => {
          const far = high ? 70 : house ? 29 : 36
          let count = 0
          for (const m of b.locations) {
            pos.setFromMatrixPosition(m).sub(cam)
            const depth = pos.x * dir.x + pos.z * dir.z
            if (
              depth < -margin ||
              depth > far ||
              Math.abs(pos.z * dir.x - pos.x * dir.z) > Math.max(depth, 0) * limit + margin
            )
              continue
            mesh.setMatrixAt(count++, m)
          }
          mesh.count = count
          mesh.visible = count > 0
          mesh.instanceMatrix.needsUpdate = true
        })
      }
      if (b.mat === gfx.towerMat) mesh.renderOrder = 5
      gfx.scene.add(mesh)
    }
    this.cityGlow = this.glows()
    this.strike = this.lightning()
    const sparks = new T.BufferGeometry()
    const pts = []
    for (const f of this.fire) {
      for (let i = 0; i < 87; i++)
        pts.push(f.position.x + rand() * 2 - 1, rand() * 3, f.position.z + rand() * 2 - 1)
    }
    sparks.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    this.embers = new T.Points(
      sparks,
      new T.ShaderMaterial({
        vertexShader: `uniform float clock;
      void main(){
         vec3 p=position;
         float age=fract(clock*.62+p.y);
         p.y=1.+age*3.6;p.x-=age*(1.38+sin(clock*6.+p.z)*.32);
         vec4 mv=modelViewMatrix*vec4(p,1.);
         gl_Position=projectionMatrix*mv;
         gl_PointSize=clamp(48./-mv.z,1.,6.)*(1.-age);
      }`,
        fragmentShader: `void main(){gl_FragColor=vec4(1.,.33,.038,.97);}`,
        uniforms: gfx.effects,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    gfx.scene.add(this.embers)
  }
  private instance(
    key: string,
    m: T.Matrix4,
    geometry?: T.BufferGeometry,
    material?: T.Material,
    color?: T.Color,
  ) {
    let b = this.batches.get(key)
    if (!b) {
      b = {
        geo: geometry ?? this.gfx.assets[key],
        mat: material ?? this.gfx.cityMat,
        locations: [],
        colors: [],
      }
      this.batches.set(key, b)
    }
    b.locations.push(m)
    if (color) b.colors.push(color)
  }
  private box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    lit = 0,
    yaw = 0,
    tilt = 0,
  ) {
    const key = 'blocks' + lit
    const g = this.batches.has(key) ? undefined : tint(new T.BoxGeometry(), rgb('#ffffff'), lit)
    this.instance(key, transform(x, y, z, yaw, w, h, d, 0, tilt), g, undefined, rgb(color))
  }
  private glow(x: number, y: number, z: number, w: number, h: number, col: string, alpha: number, mode = 0) {
    const c = rgb(col)
    this.glowData.push([x, y, z, w, h, c.r * alpha, c.g * alpha, c.b * alpha, mode])
  }
  private glows() {
    const geo = new T.PlaneGeometry()
    const n = this.glowData.length
    geo.setAttribute(
      'mode',
      new T.InstancedBufferAttribute(new Float32Array(this.glowData.map((d) => d[8])), 1),
    )
    const g = new T.InstancedMesh(
      geo,
      new T.ShaderMaterial({
        vertexShader: `
        varying vec2 vUv;
        varying vec3 colorOut;
        uniform float clock;
        attribute float mode;
        varying float kind;
        void main(){
          vUv=uv;kind=mode;
          vec4 mv=viewMatrix*instanceMatrix[3];
          mv.xy+=position.xy*vec2(instanceMatrix[0][0],instanceMatrix[1][1]);
          colorOut=instanceColor;
          if(mode==1.)colorOut*=.9+.11*sin(23.*clock)+.078*cos(17.*clock);
          gl_Position=projectionMatrix*mv;
        }`,
        fragmentShader: `
        varying vec2 vUv;
        varying vec3 colorOut;
        varying float kind;
        uniform float clock;
        uniform sampler2D clouds;
        void main(){
          vec2 p=(vUv-.5)*2.;
          float d=dot(p,p);
          float a=max(0.,1.-d);
          if(kind==2.){
            float f=texture2D(clouds,p*.4+clock*vec2(.025,.003)).r;
            a*=a*f;
          }else a=a*a*a/(1.+7.*d);
          gl_FragColor=vec4(colorOut*colorOut*1.16,a);
        }`,
        uniforms: this.gfx.effects,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      n,
    )
    this.glowData.forEach(([x, y, z, w, h, r, gc, b], i) => {
      g.setMatrixAt(i, transform(x, y, z, 0, w, h, 1))
      g.setColorAt(i, new T.Color().setRGB(r, gc, b))
    })
    g.frustumCulled = false
    g.renderOrder = 4
    this.gfx.scene.add(g)
    return g
  }
  private sign(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    yaw: number,
    color: string,
    vertical = false,
    bright = true,
  ) {
    const id = text + color + vertical
    let mat = this.signs.get(id)
    if (!mat) {
      const width = vertical ? 160 : 1024,
        height = vertical ? 850 : Math.round((width * h) / w)
      const map = canvasMap(width, height, (c) => {
        c.fillStyle = '#090d18'
        c.fillRect(0, 0, width, height)
        c.shadowBlur = 22
        c.shadowColor = color
        c.lineWidth = 4
        c.strokeStyle = color
        c.strokeRect(7, 7, width - 14, height - 14)
        c.font =
          '400 ' +
          (vertical ? Math.min(width * 0.77, (height / text.length) * 0.86) : height * 0.78) +
          'px Anton'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        for (let j = 0; j < 3; j++) {
          c.fillStyle = j < 2 ? color : '#fff4db'
          if (vertical)
            Array.from(text).forEach((letter, i) =>
              c.fillText(letter, width / 2, 17 + ((i + 0.5) * (height - 30)) / text.length, width * 0.86),
            )
          else c.fillText(text, width / 2, height * 0.538, width * 0.935)
        }
        c.shadowBlur = 0
        for (let i = 0; i < height; i += 5) {
          c.fillStyle = 'rgba(0,5,15,.17)'
          c.fillRect(0, i, width, 1)
        }
      })
      mat = new T.ShaderMaterial({
        vertexShader: basicVert,
        fragmentShader: `
        uniform sampler2D signage;
        varying vec2 vUv;
        varying vec3 wp;
        uniform float clock;
        void main(){
          float flicker=sin(clock*18.+wp.z*.64);
          float blink=sin(clock*3.+floor(wp.z*.21));
          float d=length(cameraPosition-wp);
          vec3 col=texture2D(signage,vUv).rgb;
          col*=blink>.958&&flicker>.2?.19:1.04;
          col=mix(col,vec3(.064,.21,.26),smoothstep(8.,70.,d));
          gl_FragColor=vec4(col*col*2.36,1.);
        }`,
        uniforms: { ...this.gfx.effects, signage: { value: map } },
        side: T.DoubleSide,
      })
      this.signs.set(id, mat)
    }
    this.instance(id, transform(x, y, z, yaw, w, h, 1), plane, mat)
    if (bright)
      this.glow(
        x + Math.sin(yaw) * 0.35,
        y,
        z + Math.cos(yaw) * 0.35,
        w * 1.24 + 2,
        h * 1.62 + 2,
        color,
        0.39,
      )
  }
  private buildCity() {
    const labels = [
      'KEDAI UBAT',
      'RESTORAN 24 JAM',
      'PASAR MALAM',
      'KOPI AIS',
      'PASAR CHOW KIT',
      'KEDAI RUNCIT',
    ]
    // Integrate the light scattered in the mist inside a tapered volume.
    // The closed mesh limits fragment work to pixels under each fixture.
    const cone = new T.CylinderGeometry(.25, 2.58, 7.36, 20).translate(0, -3.68, 0)
    const shaft = new T.ShaderMaterial({
      uniforms: this.gfx.effects,
      vertexShader: `
        varying vec3 wp, source;
        void main(){
          source=instanceMatrix[3].xyz;
          wp=position+source;
          gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        }`,
      fragmentShader: `
        varying vec3 wp, source;
        uniform sampler2D clouds;
        uniform float clock;
        void main(){
          vec3 ray=normalize(wp-cameraPosition);
          vec3 p=wp-source;
          float density=0.;
          float stride=.45;
          for(int j=0;j<12;j++){
            p+=ray*stride;
            float h=-p.y;
            float rad=.25+.317*h;
            float profile=1.-smoothstep(.0,rad,length(p.xz));
            density+=profile*step(.0,h)*(1.-smoothstep(5.,7.37,h))/(.42+.16*h*h);
          }
          float noise=texture2D(clouds,(wp.xy+wp.zy)*.079+clock*vec2(.013,.045)).r;
          gl_FragColor=vec4(vec3(.23,.65,1.),density*(.063+.072*noise));
        }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    })
    for (const s of [-1, 1]) {
      const yaw = (-s * pi) / 2
      this.box(s * 10.48, 0.054, 0, 3.5, 0.23, 124, '#585c62')
      for (let i = -8; i <= 8; i++) {
        const z = i * 7.5
        this.instance('shophouse' + Math.floor(rand() * 3), transform(11.69 * s, 0.14, z, yaw))
        const c = (i + (s > 0 ? 1 : 0)) % 2 === 0 ? aqua : pink
        this.sign(labels[(i + 24 + (s > 0 ? 4 : 1)) % 6], s * 9.514, 4, z, 7.15, 0.91, yaw, c)
        this.glow(8.65 * s, 2.93, z, 4.2, 5.3, c, 0.32)
        this.box(s * 9.7, 3.39, z, 0.08, 0.067, 7.06, c, 1)
        if (i % 2 === 0) {
          this.instance('lamp', transform(s * 8.6, 0, z - 3.3, yaw))
          this.glow(6.27 * s, 7.18, z - 3.32, 4, 4, '#72eeff', 0.42)
          this.glow(6.27 * s, 7.3, z - 3.32, 4, 0.36, '#83faff', 0.72)
          this.instance('light cones', transform(s * 6.31, 7.36, z - 3.3), cone, shaft)
        }
        if ((s > 0 && i % 2 === 0) || (s < 0 && i % 2)) {
          const hotel = i % 4 === 0
          const txt = hotel ? 'HOTEL' : i % 3 === 0 ? 'MAMAK' : 'PASAR'
          const tint = hotel ? pink : i % 3 === 0 ? gold : aqua
          this.box(s * 8.24, 7.29, z, 1.31, 5.23, 0.32, '#251b2d')
          this.box(s * 9.48, 9.39, z, 3, 0.13, 0.14, '#27303c')
          this.sign(txt, s * 8.24, 7.29, z + 0.169, 1.24, 5.14, 0, tint, true)
          this.sign(txt, s * 8.24, 7.29, z - 0.169, 1.24, 5.14, pi, tint, true)
          this.glow(s * 8.22, 7.3, z + 0.33, 3.1, 8.3, tint, 0.46)
        }
        if (i % 3 === -1 || i % 3 === 1) {
          this.instance('mamak', transform(s * 7.67, 0, z + 0.33, yaw))
          this.glow(s * 7.4, 1.54, z, 3.4, 2.86, gold, 0.42)
          this.blocks.push({ x: s * 7.7, z: z + 0.33, w: 0.8, d: 1.5 })
        }
      }
      for (let i = 0; i < 28; i++) {
        const x = s * (16.2 + rand() * 12),
          z = rand() * 148 - 74,
          h = 12 + rand() * 35
        this.instance(
          'towers',
          transform(x, h / 2, z, 0, 5 + rand() * 6, h, 5 + rand() * 6),
          new T.BoxGeometry(),
          this.gfx.towerMat,
        )
        if (i % 3 === 0) this.box(x, h + 0.05, z, 6, 0.19, 6.93, rand() < 0.5 ? pink : aqua, 1)
      }
    }
    // Monorail guideway and piers
    for (let i = -4; i <= 4; i++) {
      const z = 15 * i - 1.6
      this.box(-5.87, 3.8, z, 1.07, 7.6, 1.26, '#827a78')
      this.blocks.push({ x: -5.87, z, w: 0.54, d: 0.63 })
      for (const s of [-1, 1]) {
        this.box(-5.87 + s * 0.94, 6.74, z, 0.54, 3.15, 1.23, '#857977', 0, 0, -s * 0.82)
        this.box(-5.87 + s * 1.53, 8.76, z, 0.22, 1.02, 15, '#5a6373')
        this.box(-5.87 + s * 1.6, 8.44, z, 0.135, 0.054, 15, aqua, 1)
      }
      this.box(-5.87, 7.95, z, 3.21, 0.85, 15, '#68606a')
      this.box(-5.87, 9.3, z, 1.08, 1.85, 15, '#5e5551')
      this.box(-5.87, 2.27, z, 1.12, 0.084, 1.31, '#ff3060', 1)
      if (i % 2 === 0) {
        this.box(-3.04, 6.42, z, 4.84, 1.36, 0.17, '#1e373a')
        this.sign('CHOW KIT', -3.04, 6.42, z + 0.091, 4.77, 1.26, 0, aqua)
        this.sign('CHOW KIT', -3.04, 6.42, z - 0.091, 4.77, 1.26, pi, aqua)
        this.box(-3.04, 5.33, z, 4.84, .76, .17, '#1e263a')
        for (const face of [-1, 1])
          this.sign('MONORAIL', -3.04, 5.33, z + face * .091, 4.77, .72, face < 0 ? pi : 0, pink)
        for (const x of [-4.92, -1.37]) this.box(x, 7.35, z, .079, 1.18, .09, '#485463')
      }
    }
    for (const z of [-25, 2.86, 33]) {
      this.box(7.02, 5.13, z, 3.86, 1.13, .24, '#222136')
      for (const face of [-1, 1])
        this.sign('BAZAAR', 7.02, 5.13, z + face * .129, 3.8, 1.06, face < 0 ? pi : 0, gold)
      for (const y of [4.71, 5.53]) this.box(9.79, y, z, 2, .1, .12, '#535668')
      this.box(8.63, 6, z, 3.31, .073, .11, '#535668', 0, 0, .25)
    }
    // Sagging lines over the avenue
    const wire = new T.MeshBasicMaterial({ color: 0x0b101b })
    for (let i = 0; i < 9; i++) {
      const z = i * 14 - 51
      if (z > -54 && z < 22) continue
      for (let j = 0; j < 4; j++) {
        const y = 10 + rand() * 4
        const line = new T.CatmullRomCurve3([
          vec(-10, y + 1, z + j * 0.3),
          vec(-2, y - 1, z + 1),
          vec(10, y + rand() * 3, z + 2 + j * 0.51),
        ])
        this.gfx.scene.add(new T.Mesh(new T.TubeGeometry(line, 14, 0.018 + rand() * 0.02, 4), wire))
      }
    }
    for (let i = 0; i < 185; i++) {
      const x = rand() * 17 - 8.5,
        z = rand() * 80 - 40
      this.box(
        x,
        0.018,
        z,
        0.055 + rand() * 0.2,
        0.032 + rand() * 0.1,
        0.077 + rand() * 0.24,
        rand() > 0.48 ? '#777975' : '#313138',
        0,
        rand() * 6,
      )
    }
    for (let i = -5; i <= 5; i++) {
      this.glow(rand() * 7 - 3.5, 0.74, i * 8 - 4, 26, 5.64, i % 2 === 0 ? '#2cacbf' : '#7595c3', 0.26, 2)
    }
  }
  private buildSkyline() {
    const tube = (x: number, y: number, z: number, r: number, h: number, c: string, lit = 0) => {
      const key = 'cylinder' + lit
      this.instance(
        key,
        transform(x, y, z, 0, r, h, r),
        this.batches.has(key) ? undefined : tint(new T.CylinderGeometry(1, 1, 1, 12), rgb('#ffffff'), lit),
        undefined,
        rgb(c),
      )
    }
    for (let j = 0; j < 48; j++) {
      const x = rand() * 160 - 80,
        z = -(75 + rand() * 70),
        h = rand() * 12 + 4
      this.instance('towers', transform(x, h * 0.5, z, 0, 5 + rand() * 10, h, 6 + rand() * 5))
      this.instance('towers', transform(x, h * 0.8, -z, 0, 7, h * 1.6, 9))
    }
    for (const x of [-4.84, 4.84]) {
      for (let i = 0; i < 39; i++) {
        const y = 1.125 * i + 1,
          r = 3.39 - Math.max(0, i - 21) * 0.1 - Math.floor(i / 7) * 0.162
        tube(x, y, -99, r, 1.14, '#091526')
        tube(x, y + 0.47, -99, r + 0.22, 0.149, '#9feafc', 1)
        if (i < 31) tube(x - 1.1, y, -98, r * 0.95, 0.79, '#0b2337')
      }
      tube(x, 45.6, -99, 0.76, 3.47, '#acffff', 1)
      tube(x, 48.1, -99, 0.32, 2.12, '#79e5f8', 1)
      tube(x, 50.6, -99, 0.09, 4.88, '#afffff', 1)
      tube(x, 53.1, -99, 0.16, 0.37, pink, 1)
      this.glow(x, 45, -97, 7, 29, '#2efaff', 0.71)
    }
    this.box(0, 23, -99, 11, 1.1, 1.2, '#173746')
    this.box(0, 23.47, -99, 11, 0.51, 1.3, '#82edff', 1)
    for (const s of [-1, 1]) this.box(2.14 * s, 20.4, -99, 0.31, 6, 1, '#6bcbef', 1, 0, s * 0.77)
    tube(-22, 16, -88, 0.75, 32, '#314056')
    tube(-22, 33, -88, 2.67, 2.74, '#272338')
    for (let i = 0; i < 4; i++) tube(-22, 32 + i * 0.84, -88, 2.86, 0.26, '#ff618b', 1)
    tube(-22, 37, -88, 0.57, 6, '#bdadcf', 1)
    tube(-22, 41, -88, 0.141, 6, '#ff88b2', 1)
    this.glow(-22, 33, -85, 13, 8, pink, 0.52)
  }
  private buildTraffic() {
    for (const [x, z, yaw] of [
      [4.96, 4, 0.38],
      [-4.08, 28, -0.5],
      [4.42, -20, -0.57],
      [-4.3, -32, 0.19],
      [5, 26, 1.6],
      [-5.2, 8, -0.51],
    ]) {
      this.instance('myvi', transform(x, -0.08, z, yaw, 1, 1, 1, -0.04, 0.047))
      this.blocks.push({
        x,
        z,
        w: 0.86 + Math.abs(Math.sin(yaw)) * 1.14,
        d: 0.92 + Math.abs(Math.cos(yaw)) * 0.99,
      })
      for (const s of [-1, 1]) {
        this.glow(
          x + Math.sin(yaw) * 2 + Math.cos(yaw) * s * 0.53,
          0.83,
          z + Math.cos(yaw) * 2 - Math.sin(yaw) * s * 0.53,
          2,
          1.24,
          '#97eaff',
          0.6,
        )
      }
    }
    this.instance('rapidkl', transform(-5.57, -0.12, -11.36, 0.124, 1, 1, 1, 0, -0.112))
    this.sign('KL  100   RapidKL', -4.62, 2.73, -6.068, 2.36, 0.303, 0.124, gold, false)
    this.blocks.push({ x: -5.58, z: -11.36, w: 1.65, d: 5.28 })
    for (const [x, z, yaw] of [
      [2, -10, 0.46],
      [-0.24, -11, 0.44],
      [-6, 20, 0],
      [4, 14, -0.6],
      [0.6, 33, 0.36],
      [-7, -29, 0],
    ]) {
      this.instance('barricade', transform(x, 0, z, yaw))
      this.blocks.push({ x, z, w: 1.16, d: 0.26 + Math.abs(Math.sin(yaw)) })
    }
    for (const z of [-41, 40])
      for (let j = -3; j <= 3; j++) this.instance('barricade', transform(j * 2.55, 0, z))
    this.burn(5.03, 1.95, 5.52, 1.64)
    this.burn(-5.31, 2.6, -7.68, 2.5)
    this.burn(-4.44, 1.9, 29.32, 1.69)
  }
  private burn(x: number, y: number, z: number, r: number) {
    const f = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        uniforms: this.gfx.effects,
        vertexShader: worldVert,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        fragmentShader: `
        uniform float clock;
        uniform sampler2D clouds;
        varying vec2 vUv;
        void main(){
          vec2 p=vUv;
          vec2 t=vec2(p.x*.67,p.y*.44-clock*.29);
          float n=texture2D(clouds,t).r*.7+texture2D(clouds,2.3*t-clock*.23).r*.3;
          float b=n+.39-p.y*.73-abs(p.x-.61+p.y*.25)*1.63;
          vec3 col=mix(vec3(.96,.089,.002),vec3(1.,.65,.092),smoothstep(.15,.44,b));
          col+=vec3(.27,.35,.61)*smoothstep(.43,.77,b);
          gl_FragColor=vec4(col*col*3.14,smoothstep(.06,.23,b)*(1.-smoothstep(.73,1.,p.y))*smoothstep(0.,.23,p.y));
        }`,
      }),
    )
    f.scale.set(r * 1.98, r * 2.42, 1)
    f.position.set(x, y, z)
    this.fire.push(f)
    this.gfx.scene.add(f)
    this.glow(x, y - 0.5, z + 0.33, r * 4.4, r * 4.6, '#ff4a0b', 0.85, 1)
    this.glow(x, y - 0.61, z + 0.14, r * 2.84, r * 2.19, '#ff730b', 0.85, 1)
    this.glow(x - 0.91, y + 2.28, z, r * 4.2, r * 6.1, '#d8590f', 0.68, 2)
  }
  private lightning() {
    const bolt = canvasMap(1024, 1536, (c) => {
      function branch(x: number, y: number, w: number, len: number, dx: number) {
        c.beginPath()
        c.moveTo(x, y)
        const fork = []
        for (let i = 0; i < len; i++) {
          x += rand() * 38 - 19 + dx
          y += rand() * 22
          c.lineTo(x, y)
          if (rand() < 0.082 && w > 1.6) fork.push([x, y])
        }
        c.strokeStyle = '#e5ffff'
        c.shadowColor = '#68e7ff'
        c.lineWidth = w
        for (const blur of [44, 17, 6]) {
          c.shadowBlur = blur
          c.stroke()
        }
        for (const [fx, fy] of fork) branch(fx, fy, w * 0.39, len * 0.26, rand() * 21 - 10)
      }
      branch(410, -8, 3.67, 135, 0.65)
    })
    const m = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({
        map: bolt,
        color: new T.Color(3.4, 4.1, 5.6),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    m.position.set(-10, 54, -112)
    m.scale.set(68, 102, 1)
    this.gfx.scene.add(m)
    return m
  }
  update() {
    const { effects, camera, high } = this.gfx
    const d = vec(-Math.sin(camera.rotation.y), 0, -Math.cos(camera.rotation.y))
    const limit = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect + 0.25 + Math.abs(camera.rotation.x)
    for (const cull of this.cullers) cull(camera.position, d, limit, high)
    this.strike.visible = effects.storm.value > 0
    ;(this.strike.material as T.MeshBasicMaterial).opacity = Math.min(1, effects.storm.value * 7.6)
    for (const f of this.fire)
      f.rotation.y = Math.atan2(camera.position.x - f.position.x, camera.position.z - f.position.z)
    this.embers.visible = high
    this.cityGlow.visible = true
  }
}
