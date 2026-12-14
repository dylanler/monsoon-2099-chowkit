import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`

// Keep the mirror, hands and additive emitters in linear light. Extract
// highlights before reducing their resolution, then tone map just once.
export class Post {
  readonly scene: T.WebGLRenderTarget
  private levels: T.WebGLRenderTarget[]
  private quad = new FullScreenQuad()
  private reduce = new T.ShaderMaterial({
    vertexShader,
    depthTest: false,
    depthWrite: false,
    uniforms: { source: { value: null as T.Texture | null }, threshold: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D source;
      uniform float threshold;
      vec3 sampleLight(vec2 p){
        vec3 c=texture2D(source,p).rgb;
        float hot=max(c.r,max(c.g,c.b));
        return c*smoothstep(threshold*.42,threshold+.0001,hot);
      }
      void main(){
        vec2 h=.76/vec2(textureSize(source,0));
        vec3 sum=sampleLight(vUv+h)+sampleLight(vUv-h)
                +sampleLight(vUv+vec2(h.x,-h.y))+sampleLight(vUv+vec2(-h.x,h.y));
        gl_FragColor=vec4(sum*.25,1.);
      }`,
  })
  private combine: T.ShaderMaterial
  constructor(private renderer: T.WebGLRenderer) {
    const hdr = renderer.extensions.has('EXT_color_buffer_float')
    const type = hdr ? T.HalfFloatType : T.UnsignedByteType
    this.scene = new T.WebGLRenderTarget(1, 1, { type })
    this.levels = Array.from({ length: 4 }, () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }))
    this.combine = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader,
      uniforms: {
        beauty: { value: this.scene.texture },
        reticle: { value: new T.Vector3() },
        glow: { value: this.levels.map((rt) => rt.texture) },
      },
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D beauty, glow[4];
        uniform vec3 reticle;
        void main(){
          vec3 col=texture2D(beauty,vUv).rgb;
          vec3 bloom=texture2D(glow[0],vUv).rgb*.054+texture2D(glow[1],vUv).rgb*.078
                    +texture2D(glow[2],vUv).rgb*.12+texture2D(glow[3],vUv).rgb*.19;
          vec2 p=vUv-.5;
          if(reticle.z>0.){
            vec2 size=vec2(textureSize(beauty,0));
            float radius=length((vUv-reticle.xy)*size)/min(size.x,size.y);
            float shield=(1.-smoothstep(.035,.23,radius))*reticle.z;
            float peak=max(col.r,max(col.g,col.b));
            col/=1.+shield*max(0.,peak-.45);
            bloom*=1.-.84*shield;
          }
          gl_FragColor=vec4((col+bloom)*(1.05-.69*dot(p,p)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          vec3 c=gl_FragColor.rgb;
          float luma=dot(c,vec3(.2126,.7152,.0722));
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
          gl_FragColor.rgb=mix(vec3(luma),c,1.15)+(grain-.5)*.012;
        }`,
    })
  }
  resize(w: number, h: number, high: boolean, aa: boolean) {
    const samples = aa ? Math.min(4, this.renderer.capabilities.maxSamples) : 0
    if (this.scene.samples !== samples) {
      this.scene.dispose()
      this.scene.samples = samples
    }
    this.scene.setSize(w, h)
    let scale = high ? 2 : 4
    for (const rt of this.levels) {
      rt.setSize(Math.ceil(w / scale), Math.ceil(h / scale))
      scale *= 2
    }
  }
  finish(aim: T.Vector2 | undefined, storm: number) {
    const reticle = this.combine.uniforms.reticle.value
    if (aim) reticle.set(.5 + aim.x * .5, .5 + aim.y * .5, Math.min(1, storm * 3))
    else reticle.z = 0
    this.quad.material = this.reduce
    let prev = this.scene
    for (const level of this.levels) {
      this.reduce.uniforms.threshold.value = prev === this.scene ? 0.93 : 0
      this.reduce.uniforms.source.value = prev.texture
      this.renderer.setRenderTarget(level)
      this.quad.render(this.renderer)
      prev = level
    }
    this.renderer.setRenderTarget(null)
    this.quad.material = this.combine
    this.quad.render(this.renderer)
  }
}
