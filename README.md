# BookShelf

Biblioteca electrónica personal para Windows, macOS y Linux, con almacenamiento local.

## Versión 0.2.0

- Biblioteca real: importa libros EPUB y PDF mediante un selector nativo. Copia los archivos al directorio de datos de BookShelf sin modificar los originales.
- Lector EPUB integrado con epub.js: cambio de página, índice, tamaño de texto, temas claro, sepia y oscuro, y reanudación por CFI (posición del texto).
- Lector PDF integrado con PDF.js: una página a la vez, navegación, salto de página, zoom y reanudación por número de página.
- Progreso, estado, favoritos y datos bibliográficos editables, guardados localmente.
- Los libros de ejemplo se han eliminado: el catálogo inicial está vacío.

## Ejecutar en escritorio

Recomendado: Node.js 22 LTS o superior y npm.

```bash
npm install
npm run desktop
```

Para actualizar una copia existente, cierra la aplicación y ejecuta `git pull`, `npm install` y `npm run desktop`.

Pulsa **Añadir libros**, selecciona un EPUB/PDF sin DRM y después **Leer**. Usa las flechas del teclado o los botones de navegación. Cierra el lector con **Biblioteca** y continúa después con **Continuar lectura**.

## Comprobar y compilar

```bash
npm test
npm run build
```

`npm run dev` muestra una vista previa de la interfaz sin acceso a los archivos. Para usar la biblioteca y los lectores, ejecuta la aplicación de escritorio.

## Datos locales

Electron guarda los libros en `library/books` y el catálogo en `library/catalog.json`, dentro de su directorio `userData`. Los originales no se borran. Los libros no se suben a Internet ni al repositorio de GitHub. Por ahora el catálogo utiliza JSON con escritura serializada y reemplazo de archivo; SQLite queda pendiente de la siguiente fase.

El proceso principal controla el acceso a los archivos con IPC limitado y valida los identificadores. Se bloquean las solicitudes HTTP/HTTPS externas y los scripts de los EPUB. Usa archivos de fuentes de confianza.

## Límites actuales

- EPUB y PDF sin DRM; archivos individuales de hasta 100 MB. Los archivos dañados o cifrados pueden no abrirse.
- Los PDF se muestran mediante renderizado de página; todavía no se incluye selección/búsqueda del texto PDF ni anotaciones.
- Las portadas son provisionales y los metadatos iniciales proceden del nombre del archivo; se pueden editar. Aún no se extraen automáticamente.
- Las colecciones, los marcadores, SQLite, las copias de seguridad y los instaladores verificados quedan pendientes.
