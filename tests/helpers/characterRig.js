import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Load the geometry and skin without browser image decoding.
export async function loadCharacterRig(name = 'player') {
  const buffer = readFileSync(new URL(`../../public/models/characters/${name}.glb`, import.meta.url))
  const size = buffer.readUInt32LE(12)
  const json = JSON.parse(buffer.subarray(20, 20 + size))
  delete json.images
  delete json.textures
  delete json.samplers
  for (const material of json.materials) delete material.pbrMetallicRoughness?.baseColorTexture
  let chunk = Buffer.from(JSON.stringify(json))
  chunk = Buffer.concat([chunk, Buffer.alloc((4 - chunk.length % 4) % 4, 32)])
  const binary = buffer.subarray(20 + size)
  const header = Buffer.alloc(20)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(20 + chunk.length + binary.length, 8)
  header.writeUInt32LE(chunk.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16)
  const glb = Buffer.concat([header, chunk, binary])
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '')
}
