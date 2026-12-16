# Preparación de BookShelf 1.0.0

Estado: candidato en preparación, no publicado.

## Validación
- Ejecutar npm ci, npm test, npm run build y npm audit.
- Resolver vulnerabilidades relevantes y actualizar Electron a una rama mantenida; regenerar package-lock.json y repetir las pruebas.
- Probar EPUB, PDF y CBR en la aplicación empaquetada, incluidos documentos dañados y archivos que excedan los límites.
- Probar instalación, actualización y desinstalación en Windows con una cuenta sin privilegios administrativos.
- Verificar que se conservan catálogo, colecciones, portadas y progreso.
- Revisar aislamiento de EPUB/PDF y límites de expansión EPUB antes de publicar.

## Copia de seguridad manual
Cerrar BookShelf por completo. Copiar el directorio library completo desde el directorio userData de Electron a otra ubicación segura. En Windows suele encontrarse bajo %APPDATA%; confirmar la carpeta de BookShelf antes de copiar. Conservar también los archivos originales. Para restaurar, cerrar la aplicación, guardar una copia de la biblioteca actual y reemplazar library por la copia completa. Probar la restauración antes de confiar en ella.

catalog.json.previous conserva el catálogo inmediatamente anterior a una escritura exitosa. No es una copia completa: puede referenciar libros o portadas que ya no existen. No se restaura automáticamente. Las copias contienen datos personales sin cifrar.

## Distribución
Ejecutar npm run package -- --win --publish never. El instalador generado debe probarse antes de publicarse. La firma Authenticode requiere un certificado o servicio de firma del titular; no incluir credenciales en Git. Un instalador sin firma puede generar advertencias de Windows. Publicar únicamente después de verificar la firma y generar SHA-256 del instalador. macOS y Linux requieren validación independiente.

No cambiar la versión a 1.0.0 ni crear una release pública hasta superar los controles anteriores.
