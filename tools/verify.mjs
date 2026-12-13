import { readdir, readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Box3 } from 'three'
import validator from 'gltf-validator'
const folder = 'public/models/'
const loader = new GLTFLoader()
let weight = 0
const files = (await readdir(folder)).filter((f) => f.endsWith('.glb'))
for (const name of [
  'barricade',
  'flare',
  'hantu',
  'survivor',
  'sleeves',
  'lamp',
  'mamak',
  'myvi',
  'pulse',
  'rapidkl',
  'scatter',
  'shophouse0',
  'shophouse1',
  'shophouse2',
]) {
  if (!files.includes(name + '.glb')) throw Error('Missing model ' + name)
}
for (const file of files) {
  const data = await readFile(folder + file)
  weight += data.length
  const { issues } = await validator.validateBytes(new Uint8Array(data))
  if (issues.numErrors || issues.numWarnings)
    throw Error(file + ' ' + JSON.stringify(issues.messages.slice(0, 3)))
  const { scene } = await loader.parseAsync(new Uint8Array(data).buffer, '')
  if (file === 'sleeves.glb' && (!scene.getObjectByName('left') || !scene.getObjectByName('right')))
    throw Error('Missing sleeve')
  if (file === 'hantu.glb' || file === 'survivor.glb') {
    for (const joint of [
      'chest',
      'skull',
      'coatL',
      'coatR',
      ...(file === 'hantu.glb' ? ['cowl', 'plateL', 'plateR', 'finL', 'finR'] : []),
      'upperL',
      'upperR',
      'armL',
      'armR',
      'thighL',
      'thighR',
      'shinL',
      'shinR',
    ]) {
      if (!scene.getObjectByName(joint)) throw Error(file + ' missing joint ' + joint)
    }
  }
  const bounds = new Box3().setFromObject(scene)
  if (bounds.isEmpty() || !Number.isFinite(bounds.min.length() + bounds.max.length())) throw Error(file)
  console.log(file, data.length, 'bytes', scene.children.length, 'nodes, OK')
}
console.log(files.length, 'models |', weight, 'bytes | 0 warnings or errors')
if (weight > 10000000) throw Error('Size budget exceeded')
