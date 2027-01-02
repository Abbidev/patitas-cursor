// Borde blanco alrededor de lo que ya se dibujo en el canvas. Trabaja sobre la imagen, asi sirve para cualquier mascota.
import * as THREE from 'three';

export function crearContorno(render) {
  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), escena = new THREE.Scene();
  let copia = null;
  const material = new THREE.ShaderMaterial({
    uniforms: { imagen: { value: null }, radio: { value: new THREE.Vector2() }, fino: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 uv2; void main() { uv2 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // La sombra del piso es transparente (menos de 0.25): no cuenta como mascota y no lleva borde
    // Los bigotes tampoco: son mas finos que 'fino', asi que nunca estan llenos arriba y abajo a la vez
    fragmentShader: `varying vec2 uv2; uniform sampler2D imagen; uniform vec2 radio, fino;
      float lleno(vec2 p) { return smoothstep(0.35, 0.95, min(texture2D(imagen, p).a, min(texture2D(imagen, p + fino).a, texture2D(imagen, p - fino).a))); }
      void main() {
        float yo = smoothstep(0.2, 1.0, texture2D(imagen, uv2).a), cerca = 0.0;
        for (int i = 0; i < 24; i++) {
          float a = float(i) * 0.26179939; vec2 d = vec2(cos(a), sin(a)) * radio;
          cerca = max(cerca, max(lleno(uv2 + d), max(lleno(uv2 + d * 0.66), lleno(uv2 + d * 0.33))));
        }
        float k = cerca * (1.0 - yo);
        gl_FragColor = vec4(vec3(k), k);
      }`,
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); plano.frustumCulled = false; escena.add(plano);
  const tam = new THREE.Vector2();
  return function dibujar(grosor, normal) { // en pixeles de pantalla
    render.getDrawingBufferSize(tam);
    if (!copia || copia.image.width !== tam.x || copia.image.height !== tam.y) {
      copia?.dispose(); copia = new THREE.FramebufferTexture(tam.x, tam.y);
      copia.minFilter = copia.magFilter = THREE.LinearFilter; copia.generateMipmaps = false; material.uniforms.imagen.value = copia;
    }
    render.copyFramebufferToTexture(copia);
    material.uniforms.radio.value.set(1 / tam.x, 1 / tam.y).multiplyScalar(grosor * render.getPixelRatio());
    material.uniforms.fino.value.set(0, 0.24 * normal * render.getPixelRatio() / tam.y);
    render.autoClear = false; render.render(escena, camara); render.autoClear = true;
  };
}
