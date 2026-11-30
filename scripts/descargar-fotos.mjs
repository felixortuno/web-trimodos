// Descarga las fotos de los posts de LinkedIn de Grupo Trimodos a public/img
// Uso: npm run fotos
import { readFile, writeFile } from 'node:fs/promises';
const lista = JSON.parse(await readFile(new URL('./fotos.json', import.meta.url)));
for (const [nombre, url] of Object.entries(lista)) {
  const r = await fetch(url);
  if (!r.ok) { console.error('✗', nombre, r.status); continue; }
  await writeFile(new URL('../public/img/' + nombre, import.meta.url), Buffer.from(await r.arrayBuffer()));
  console.log('✓', nombre);
}
