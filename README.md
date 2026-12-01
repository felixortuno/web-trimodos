# Web Grupo Trimodos

Web única para Grupo Trimodos y sus empresas (Stinsa, Transargi, Intraser). Es una web narrativa en 3D que se recorre con el scroll:

1. **Inicio**: la grúa pórtico (la de STINSA en 1983) saca la **I** de TRIMODOS y la convierte en un contenedor.
2. **Ruta**: con la pantalla partida, el contenedor viaja en camión, pasa al tren y después al barco. Abajo se desplazan los servicios.
3. **Portal**: se abren las puertas del contenedor y se entra en él.
4. **Empresas**: Stinsa, Transargi e Intraser.
5. **Trayectoria**: contador de 1983 al año actual, con los hitos y las fotos fundidas.
6. **Red**: mapa con los centros, las flotas, los puertos y el origen.
7. **Compromisos**, **Contacto** y pie de página (herramientas, acceso clientes, políticas, ayudas UE).

Tecnología: Vite, Three.js (modelos 3D generados por código, sin ficheros externos) y Lenis. Es una web estática, sin servidor: no toca Odoo, solo enlaza a sus páginas.

## Arrancar en local

```bash
npm install
npm run fotos     # descarga las fotos de los posts de LinkedIn a public/img
npm run dev       # http://localhost:5173
```

Para compilar: `npm run build` (genera la carpeta `dist/`) y `npm run preview` para verla.

## Publicar en GitHub Pages

1. Crea el repositorio (por ejemplo, dentro de la organización `grupo-trimodos`, que ya publica `revision-gasoleo`) y sube el proyecto.
2. En GitHub, ve a **Settings → Pages → Source: GitHub Actions**.
3. Cada `push` a `main` publica la web automáticamente (`.github/workflows/deploy.yml`).

> Las fotos de `public/img` deben estar en el repositorio: ejecuta `npm run fotos` antes del primer commit.

## Estructura

```
index.html              estructura y textos (con data-i18n)
src/i18n.js             textos ES / EN
src/main.js             scroll, secciones, mapa e idioma
src/three/world.js      coreografía 3D ligada al scroll
src/three/models.js     grúa, contenedor, camión, tren, barco y escenario
src/styles.css          estilos
src/map-data.js         silueta de España y coordenadas de los nodos
public/logos/           logos con fondo transparente (PNG) y vectores (SVG)
public/img/             fotos (de LinkedIn, con npm run fotos)
scripts/fotos.json      lista de fotos de LinkedIn
```

## Fuente de los textos

Los textos se basan en `contexto-grupo-trimodos.md` (ficha del proyecto, 20/10/2026). No se publican facturación, plantilla, número de camiones, toneladas, clientes con nombre ni certificaciones.

## Pendiente

- [ ] Intraser no tiene logotipo: aparece su nombre en azul (`--intraser: #1F6FD1`, provisional). Falta confirmar el azul exacto.
- [ ] Colores de marca: están aproximados a partir de los logos. Hay que sustituirlos por los del manual si existe (`:root` en styles.css y `C` en models.js).
- [ ] Córdoba: aparece junto a los 37.000 m² en la historia de 2019, pero no en la lista de instalaciones. No está en el mapa.
- [ ] Ayudas UE: confirmar el texto del aviso y añadir los logos oficiales de financiación.
- [ ] ¿Se incluye Cubax en esta web?

## Parámetros de prueba

- `?q=0` … `?q=3`: fija el nivel de calidad (0 = máxima, 3 = mínima) en lugar del ajuste automático.
- `?always`: dibuja continuamente (por defecto, la escena deja de dibujarse cuando no hay scroll para ahorrar batería).
- En la consola del navegador, `__gt.info()` muestra el nivel de calidad elegido y el número de piezas dibujadas.
