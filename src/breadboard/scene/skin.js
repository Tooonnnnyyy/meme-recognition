// A photo laid over the scene from where it was taken: seen from there nothing changes, and
// from anywhere else the board stands out of the table it lies on.
import * as THREE from 'three'

const VERTEX = 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
// behind: what the board hid from the phone stays dark. Nobody knows what is there.
const FRAGMENT = `varying vec3 at; uniform sampler2D photo; uniform mat4 look; uniform vec2 size; uniform float show; uniform vec3 phone; uniform vec3 low; uniform vec3 high; uniform float behind; uniform float soft;
void main() {
  vec4 q = look * vec4(at, 1.0); vec2 p = q.xy / q.z / size; if (q.z <= 0.0 || p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
  vec3 c = texture2D(photo, vec2(p.x, 1.0 - p.y)).rgb;
  if (behind > 0.5) { vec3 way = phone - at, a = (low - at) / way, b = (high - at) / way, near = min(a, b), far = max(a, b); float first = max(max(near.x, near.y), near.z), last = min(min(far.x, far.y), far.z); if (last > max(first, 0.001) && first < 1.0) c *= 0.16; }
  vec2 rim = smoothstep(vec2(0.0), vec2(soft), p) * smoothstep(vec2(0.0), vec2(soft), 1.0 - p); gl_FragColor = vec4(c, show * rim.x * rim.y);
  #include <colorspace_fragment>
}`

// P: scene to picture, as eyeOf gives it. phone: where the picture was taken. box: the board.
export function makeSkin(picture, P, phone, box) {
  const photo = new THREE.CanvasTexture(picture); photo.colorSpace = THREE.SRGBColorSpace; photo.anisotropy = 8
  const look = new THREE.Matrix4().set(...P, 0, 0, 0, 1), made = []
  const cover = (geometry, behind) => {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, uniforms: { photo: { value: photo }, look: { value: look }, size: { value: new THREE.Vector2(picture.width, picture.height) }, show: { value: 1 }, soft: { value: 0.004 }, phone: { value: phone }, low: { value: box.min }, high: { value: box.max }, behind: { value: behind ? 1 : 0 } } })
    const mesh = new THREE.Mesh(geometry, material); mesh.show = (value, soft = 0.004) => { material.uniforms.show.value = value; material.uniforms.soft.value = soft; mesh.visible = value > 0.002 }; made.push(mesh); return mesh
  }
  const size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3())
  const table = cover(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, box.min.y - 0.02, 0), true), board = cover(new THREE.BoxGeometry(size.x, size.y, size.z).translate(middle.x, middle.y + 0.006, middle.z), false); table.renderOrder = -2; board.renderOrder = 4
  return { table, board, dispose: () => { photo.dispose(); made.forEach(m => { m.geometry.dispose(); m.material.dispose() }) } }
}
