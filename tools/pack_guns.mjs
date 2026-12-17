// Packs selected Arsenal guns (LOD0 gltf + bin + PNG maps) into single-file GLBs with WebP textures.
// node tools/pack_guns.mjs <arsenal root> [gun id ...]      (needs ffmpeg on PATH; without ids it packs the guns of the Depot)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const root = process.argv[2], out = path.resolve('public/models/guns'), tmp = path.resolve('node_modules/.gun-tmp.webp');
const ids = process.argv.length > 3 ? process.argv.slice(3) : ['rifle_m4a1_sopmod', 'rifle_ak47_akm', 'smg_hk_mp5a3', 'pistol_m1911a1', 'pistol_desert_eagle_50', 'rev_colt_python_357',
  'sg_remington_870_tact', 'sg_coach_sawed_off', 'west_winchester_1873', 'sniper_ai_awm', 'lmg_m249_saw', 'lnch_rpg7'];
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(path.dirname(tmp), { recursive: true });
const lod0 = path.join(root, 'models/lod0');
for (const id of ids) {
  const dir = fs.readdirSync(lod0).map((d) => path.join(lod0, d)).find((d) => fs.existsSync(path.join(d, `gun_${id}_LOD0.gltf`)));
  const g = JSON.parse(fs.readFileSync(path.join(dir, `gun_${id}_LOD0.gltf`)));
  const parts = [fs.readFileSync(path.join(dir, decodeURIComponent(g.buffers[0].uri)))];
  let len = parts[0].length; const pad = () => { const p = (4 - (len % 4)) % 4; if (p) { parts.push(Buffer.alloc(p)); len += p; } }; pad();
  for (const img of g.images) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, decodeURIComponent(img.uri)), '-c:v', 'libwebp', '-quality', img.name === 'normal' ? '95' : '90', tmp]);
    const b = fs.readFileSync(tmp);
    g.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: b.length });
    parts.push(b); len += b.length; pad();
    delete img.uri; img.mimeType = 'image/webp'; img.bufferView = g.bufferViews.length - 1;
  }
  for (const t of g.textures) { t.extensions = { EXT_texture_webp: { source: t.source } }; delete t.source; }
  g.extensionsUsed = [...new Set([...(g.extensionsUsed || []), 'EXT_texture_webp'])]; g.extensionsRequired = [...new Set([...(g.extensionsRequired || []), 'EXT_texture_webp'])];
  g.buffers = [{ byteLength: len }];
  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const h = Buffer.alloc(12), c1 = Buffer.alloc(8), c2 = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + json.length + len, 8);
  c1.writeUInt32LE(json.length, 0); c1.writeUInt32LE(0x4e4f534a, 4); c2.writeUInt32LE(len, 0); c2.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(path.join(out, `${id}.glb`), Buffer.concat([h, c1, json, c2, ...parts]));
  console.log(id, (28 + json.length + len) >> 10, 'KB');
}
fs.rmSync(tmp, { force: true });
