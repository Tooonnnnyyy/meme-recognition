// A photo laid over the scene from where it was taken: seen from there nothing changes, and
// from anywhere else the board stands out of the table it lies on.
import * as THREE from 'three'

const VERTEX = 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
// behind: once the scene is raised, what the board hid from the phone is dark, softly at the edge:
// nobody knows what is there. The same goes for what hangs over the table, see veil().
const FRAGMENT = `varying vec3 at; uniform sampler2D photo; uniform mat4 look; uniform vec2 size; uniform float show; uniform vec3 phone; uniform vec3 low; uniform vec3 high; uniform float behind; uniform float soft; uniform sampler2D veil; uniform float raised;
void main() {
  vec4 q = look * vec4(at, 1.0); vec2 p = q.xy / q.z / size; if (q.z <= 0.0 || p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
  vec4 print = texture2D(photo, vec2(p.x, 1.0 - p.y)); vec3 c = print.rgb;
  if (behind > 0.5) {
    vec2 over = mix(at, phone, (high.y - at.y) / (phone.y - at.y)).xz, mid = (low.xz + high.xz) / 2.0, half_ = (high.xz - low.xz) / 2.0; float off = 1e9;
    for (int k = 0; k < 7; k++) off = min(off, length(max(abs(mix(at.xz, over, float(k) / 6.0) - mid) - half_, 0.0)));
    c *= mix(1.0, 0.16 + 0.84 * min(smoothstep(0.0, 1.8, off), texture2D(veil, vec2(p.x, 1.0 - p.y)).r), smoothstep(0.0, 0.5, raised));
  }
  vec2 rim = smoothstep(vec2(0.0), vec2(soft), p) * smoothstep(vec2(0.0), vec2(soft), 1.0 - p); gl_FragColor = vec4(c, show * print.a * rim.x * rim.y);
  #include <colorspace_fragment>
}`

// P: scene to picture, as eyeOf gives it. phone: where the picture was taken. box: the board.
// flat: the parts alone, cut out of the same picture, for when the picture of the board is gone.
export function makeSkin(picture, P, phone, box, flat = null) {
  const printOf = canvas => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }, photo = printOf(picture), alone = flat && printOf(flat)
  const look = new THREE.Matrix4().set(...P, 0, 0, 0, 1), made = [], cloth = document.createElement('canvas'), pen = cloth.getContext('2d'), veil = new THREE.CanvasTexture(cloth); cloth.width = Math.ceil(picture.width / 2); cloth.height = Math.ceil(picture.height / 2); pen.fillStyle = '#fff'; pen.fillRect(0, 0, cloth.width, cloth.height)
  const cover = (geometry, behind, photo) => {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, uniforms: { photo: { value: photo }, look: { value: look }, size: { value: new THREE.Vector2(picture.width, picture.height) }, show: { value: 1 }, soft: { value: 0.004 }, phone: { value: phone }, low: { value: box.min }, high: { value: box.max }, behind: { value: behind ? 1 : 0 }, veil: { value: veil }, raised: { value: 0 } } })
    const mesh = new THREE.Mesh(geometry, material); mesh.show = (value, soft = 0.004, raised = 0) => { material.uniforms.show.value = value; material.uniforms.soft.value = soft; material.uniforms.raised.value = raised; mesh.visible = value > 0.002 }; made.push(mesh); return mesh
  }
  const size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3())
  const table = cover(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, box.min.y - 0.02, 0), true, photo), block = more => new THREE.BoxGeometry(size.x + more, size.y, size.z + more).translate(middle.x, middle.y + 0.006 + more, middle.z), board = cover(block(0), false, photo); table.renderOrder = -2; board.renderOrder = 4
  const parts = alone && cover(block(0.01), false, alone); if (parts) parts.renderOrder = 5
  // What the table must not show, because it stands or hangs above it: [places, radius, fade], in
  // pixels of the picture; with fade it comes back towards the last place.
  const hide = list => {
    pen.globalCompositeOperation = 'source-over'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, cloth.width, cloth.height); pen.globalCompositeOperation = 'darken'
    for (const [places, radius, fade] of list) places.forEach(([x, y], k) => {
      const light = fade ? Math.max(0, 1 - (places.length - 1 - k) / (places.length * 0.35)) : 0, tone = v => `rgb(${Array(3).fill(Math.round(255 * (light + (1 - light) * v))).join()})`, r = radius / 2, g = pen.createRadialGradient(x / 2, y / 2, r * 0.45, x / 2, y / 2, r); g.addColorStop(0, tone(0)); g.addColorStop(1, '#fff'); pen.fillStyle = g; pen.fillRect(x / 2 - r, y / 2 - r, 2 * r, 2 * r)
    })
    veil.needsUpdate = true
  }
  return { table, board, parts, veil: hide, dispose: () => { photo.dispose(); alone?.dispose(); veil.dispose(); made.forEach(m => { m.geometry.dispose(); m.material.dispose() }) } }
}
