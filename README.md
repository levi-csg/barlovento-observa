# Barlovento Observa · visor web

Visor público de lluvia de la Red Comunitaria de Observación Meteorológica.
Son archivos estáticos (HTML, CSS y JavaScript) sin compilación. Leaflet, el mapa base de Esri y las fuentes se cargan desde CDN.

```
index.html
css/estilos.css
js/datos.js     carga y une los CSV
js/app.js       mapa, filtros, resumen y ficha
assets/         logo
datos/          estaciones_{Norte,Centro,Sur}.csv y pp_diaria_{Zona}_{AAAA-MM}.csv
```

## Probar en local

El navegador no deja leer los CSV si abres `index.html` con doble clic. Usa un servidor simple desde la carpeta del proyecto:

```
python -m http.server 8000
```

Luego abre http://localhost:8000

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a la raíz de un repositorio de GitHub. No hace falta subir `diseno/` ni los zip.
2. En el repositorio entra a **Settings → Pages**. En **Source** elige *Deploy from a branch*, luego la rama `main` y la carpeta `/ (root)`.
3. Al cabo de un minuto el visor estará en `https://<usuario>.github.io/<repositorio>/`.

## Actualizar datos

Agrega o reemplaza los CSV en `datos/` y súbelos. Cada mes, el visor busca un archivo `pp_diaria_{Zona}_{AAAA-MM}.csv` por zona, desde 2026-11 hasta el mes actual, y pasa por alto los que no existen.
"Última carga" muestra la fecha de modificación más reciente de los CSV, según el servidor.
