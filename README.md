# BookShelf

Biblioteca electrónica personal con almacenamiento local. Instalador disponible para Windows de 64 bits.

## Descargar BookShelf

**[Descargar el instalador para Windows](https://github.com/alevegaa/bookshelf/releases/latest)**

Abre la última versión publicada y descarga el archivo `.exe` desde **Assets**. No necesitas Node.js ni Git.

Ejecuta el instalador y sigue las instrucciones. Si ya tienes BookShelf, puedes conservar tu biblioteca o iniciar una instalación limpia. El instalador no está firmado digitalmente; Windows puede mostrar una advertencia.

## Actualizaciones en Windows desde la versión 1.1.0

Si usas la 1.0.0, instala la nueva versión manualmente una vez y elige conservar los datos. En **Configuración → Actualizaciones**, BookShelf busca y descarga versiones estables al arrancar y cada seis horas. Puedes desactivar esta opción y usar **Buscar actualizaciones** cuando quieras. Al terminar la descarga, pulsa **Instalar y reiniciar** o sigue leyendo y hazlo después. Las actualizaciones desde la aplicación conservan la biblioteca y los ajustes.

Si el repositorio es privado, necesitas una cuenta con acceso. Pulsa **Crear token en GitHub**, limita el acceso a `alevegaa/bookshelf` y concede solo lectura de **Contents**. Introduce el token en la aplicación y pulsa **Guardar y comprobar**. Windows protege la credencial localmente fuera de la biblioteca y de las copias de seguridad. **Olvidar acceso** borra la copia del equipo. Si el token caduca, crea otro en GitHub.

Para distribuir una actualización, aumenta la versión de `package.json` y `package-lock.json`, compila el instalador de Windows y publica una versión estable de GitHub marcada como última, con etiqueta `vX.Y.Z`, instalador `BookShelf.Setup.X.Y.Z.exe` y `SHA256.txt`. El actualizador verifica el tamaño y el SHA256 que GitHub proporciona para el archivo. Reemplazar el instalador sin aumentar la versión no activa una actualización.

## Versión 1.0.0

- Instalador guiado con icono propio y conservación de datos durante las actualizaciones.
- Configuración con consulta de versión, exportación e importación de copias de seguridad.
- Mejoras de seguridad y validación de archivos.

## Versión 0.6.2

- Selector de ordenación simplificado a cinco criterios: fecha de incorporación, título, autor, progreso y valoración. La flecha contigua invierte el orden y muestra la dirección activa. Se conserva la preferencia anterior; los libros sin valorar y los autores desconocidos siguen al final.

### Versión 0.6.1

- Valoraciones en incrementos de media estrella, desde 0,5 hasta 5. Pulsa la mitad izquierda o derecha de una estrella para elegir la puntuación; se admite también la selección con teclado. Se conservan las valoraciones enteras anteriores y se permite quitar la valoración.
- Selector de ordenación junto al filtro de género: recientes (orden original de importación), título o autor de la A a la Z y de la Z a la A, progreso o valoración de mayor a menor y de menor a mayor. Los libros sin valoración y autores desconocidos quedan al final de sus respectivos criterios, en ambas direcciones. El orden se recuerda localmente y funciona en cuadrícula, lista, filtros y colecciones sin modificar el catálogo.

### Versión 0.6.0

- **Ficha de lectura** independiente de favoritos: pulsa la estrella situada junto a «Leer» en cualquier libro, tanto en cuadrícula como en lista. Puedes asignar de una a cinco estrellas o quitar la valoración, escribir y editar una reseña, indicar si recomendarías el libro (sí, no o sin decidir) y conservar varias frases favoritas con su página, capítulo o referencia opcional. Todos los campos son independientes; no hace falta haber terminado el libro.
- Para guardar una frase directamente, selecciona texto en un EPUB o PDF con capa de texto y pulsa **Guardar como frase** en el panel de marcadores y notas. En PDF se incluye el número de página; en EPUB puedes añadir tu referencia posteriormente. En los CBR y PDF escaneados las frases pueden introducirse manualmente.
- Los datos son personales y quedan en el catálogo local. Quitar un libro de una colección no afecta a su ficha; eliminarlo completamente de la biblioteca también elimina la ficha. Las bibliotecas anteriores no requieren migración. No se envían reseñas ni valoraciones a Internet.

### Versión 0.5.0

- Al pulsar **Añadir libros** dentro de una colección, los archivos importados correctamente se incluyen en esa colección automáticamente; las importaciones fallidas no dejan asociaciones.
- **Eliminar de la colección** activa una selección múltiple en la cuadrícula o lista. Selecciona las portadas que quieres quitar y confirma **Quitar seleccionados**. Los libros, archivos, progreso, notas y demás colecciones se conservan.
- Lector CBR (archivos RAR4/RAR5 con imágenes JPG, PNG, WebP o GIF): portada automática a partir de la primera imagen, género Cómic y manga, páginas ordenadas numéricamente, lectura por defecto de derecha a izquierda (clic en el lateral izquierdo para avanzar; ajustable a izquierda a derecha), zoom, ajuste de página, vista doble con portada individual, salto a página, marcadores, notas, progreso flotante y pantalla completa. El lector conserva los colores de las imágenes, no aplica textura ni ofrece ajustes tipográficos. Las preferencias de manga son independientes de EPUB/PDF.
- La extracción de CBR se realiza localmente en un hilo de trabajo, sin instalar WinRAR. La copia del CBR y las imágenes numeradas se guardan en la biblioteca local, por lo que ocupan espacio adicional. Los títulos se toman del nombre del archivo y el autor puede editarse manualmente.
- Límites de CBR: 512 MiB de archivo, hasta 3000 páginas de 32 MiB cada una y 2 GiB de imágenes extraídas en total; no se admiten RAR cifrados ni multivolumen. Por ahora no hay OCR, búsqueda de texto ni subrayados en mangas. Se conserva el formato de catálogo de 0.4.0, pero versiones anteriores no reconocen los nuevos libros CBR.

### Versión 0.4.0

- Colecciones personalizadas: crea grupos con tu propio nombre para sagas, temarios o cualquier selección de libros. Desde la barra lateral, pulsa el icono de carpeta con un +, escribe el nombre y selecciona varios libros (o crea la colección vacía). Abre una colección y pulsa **Gestionar** para cambiar el nombre, añadir o quitar libros, o eliminar solo la colección. Un libro puede pertenecer a varias colecciones.
- En los tres puntos de cada libro, selecciona las colecciones a las que pertenece o pulsa **Eliminar de la biblioteca**. Esta última acción requiere confirmación: elimina su entrada, progreso, notas, marcadores, asociaciones y copia local, pero conserva el archivo original que importaste.
- El catálogo anterior se lee automáticamente. Al guardar cambios, se convierte al formato versionado que incluye las colecciones, sin perder los libros ni el progreso. Las versiones anteriores a 0.4.0 no reconocen el formato nuevo.

### Mejoras anteriores

- Se elimina la barra de desplazamiento de la biblioteca mientras el lector está abierto. Los PDF ajustados a página completa no muestran barras de desplazamiento al 100 %; el desplazamiento interior sigue disponible al ampliar o utilizar otros modos de ajuste.
- Interfaz oscura con acentos blancos y grises neutros en los menús, controles, botones y barras de progreso. Los temas de página y los colores de subrayado se mantienen.
- Navegación con un clic o toque en los laterales del área de lectura (izquierda: anterior; derecha: siguiente). La cápsula flotante de progreso aparece al mover el puntero y se oculta tras 1,6 segundos de inactividad. Las flechas del teclado siguen disponibles; el salto de página PDF se sitúa arriba.
- PDF de hasta 1 GB: lectura local por rangos para evitar enviar el documento entero al proceso de interfaz. Se añade el género Oposiciones.
- Importación y lectura integrada de EPUB y PDF sin DRM; reanudación, progreso y favoritos.
- Extracción local automática del título, autor, género (si está disponible) y portada de los EPUB. Para los PDF se consultan los metadatos y se genera una miniatura de la primera página.
- Portadas propias en JPG, PNG y WebP, edición del título y autor, géneros predefinidos y personalizados. Un clic en la portada abre el libro; los tres puntos abren los detalles. La extracción automática también se aplica paulatinamente a los libros ya importados; respeta los cambios manuales y portadas propias. «Extraer del archivo» permite volver a detectar los campos disponibles.
- Lector con pantalla completa (F11), temas blanco (predeterminado para nuevas preferencias), sepia y oscuro, textura de papel natural activada de forma predeterminada (regulable o desactivable), ajustes de tipografía, interlineado, márgenes y ancho para EPUB, y vista de una o dos páginas según el espacio disponible. Los ajustes se muestran como botones circulares flotantes, con un único panel individual, y se aplican sin cerrar los controles. Las preferencias se guardan al modificarlas; los temas ya guardados se respetan.
- PDF: ajuste predeterminado de la página completa a la ventana. Selecciona también ajuste al ancho o tamaño original, y modifica el zoom.
- Búsqueda en el contenido, marcadores de página, subrayados de colores y notas con acceso rápido a su posición. Selecciona texto para subrayarlo o añadir una nota; los cambios se guardan en la biblioteca local.
- Índice EPUB con una entrada activa; se ha ocultado el menú nativo en inglés.

## Primeros pasos

Pulsa **Añadir libros**, selecciona un EPUB/PDF sin DRM o un CBR y después **Leer**. Usa las flechas del teclado o pulsa los laterales izquierdo y derecho del área de lectura. Cierra el lector con **Biblioteca** y continúa después con **Continuar lectura**.

## Desarrollo: comprobar y compilar

```bash
npm test
npm run build
```

Para generar un PDF de prueba de 420 MiB sin guardar archivos binarios en Git: `python tests/make-fixtures.py --large`.

`npm run dev` muestra una vista previa de la interfaz sin acceso a los archivos. Para utilizar la biblioteca y los lectores, descarga la aplicación desde Releases.

## Datos locales

Electron guarda los libros en `library/books`, las portadas en `library/covers`, las páginas CBR en `library/comics` y el catálogo, con las colecciones, el progreso y anotaciones, en `library/catalog.json`, dentro de su directorio `userData`. Eliminar un libro borra la copia gestionada y su portada, no el archivo de origen. Si el sistema operativo impide borrar algún archivo, se muestra un aviso. Los libros no se suben a Internet ni al repositorio de GitHub. Por ahora el catálogo utiliza JSON con escritura serializada y reemplazo de archivo; SQLite queda pendiente.

El proceso principal controla el acceso a los archivos con IPC limitado y valida los identificadores. El visor bloquea las solicitudes HTTP/HTTPS externas y los scripts de los EPUB. El actualizador consulta GitHub desde el proceso principal sin enviar información de los libros. Usa archivos de fuentes de confianza.

## Límites actuales

- EPUB y PDF sin DRM; EPUB de hasta 100 MB y PDF de hasta 1 GB (1024 MiB). La memoria y velocidad dependen de la complejidad del PDF, sus imágenes y páginas. Los archivos dañados o cifrados pueden no abrirse.
- Los PDF escaneados sin capa de texto se pueden leer y marcar, pero no permiten buscar ni subrayar palabras; no hay OCR. Sus páginas conservan los colores originales del documento.
- La extracción de metadatos depende de los campos que el archivo contiene; no se consulta Internet. La clasificación automática solo asigna géneros reconocidos.
- La búsqueda muestra hasta 200 coincidencias. Las vistas dobles dependen del espacio de lectura disponible.
- SQLite y la firma digital del instalador quedan pendientes.
