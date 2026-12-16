# BookShelf

Biblioteca personal de ebooks para Windows, macOS y Linux. Interfaz oscura inspirada en bibliotecas de videojuegos.

## Estado actual — 0.1.0

- [x] Base Electron + React + TypeScript + Vite.
- [x] Interfaz adaptable con búsqueda, filtros por estado y favoritos.
- [x] Vistas de cuadrícula/lista y ficha de detalle.
- [x] Importación de EPUB/PDF en modo prototipo: crea fichas temporales en memoria.
- [x] Proceso Electron con aislamiento de contexto y Node desactivado en el renderer.
- [ ] Copia real de archivos al almacenamiento administrado por la app.
- [ ] Persistencia SQLite de libros y metadatos.
- [ ] Lectores EPUB/PDF, marcadores y notas.
- [ ] Colecciones, copias de seguridad y pruebas de empaquetado.

## Requisitos

Node.js 20+ y npm.

## Desarrollo de la interfaz web

```bash
npm install
npm run dev
```

## Aplicación de escritorio

```bash
npm install
npm run desktop
```

Para generar instaladores (cuando se valide el entorno de compilación):

```bash
npm run package
```

## Arquitectura

- React + TypeScript + Vite para la interfaz.
- Electron para el escritorio.
- Preload aislado; el renderer no tiene acceso directo a Node.js.
- Próximo hito: API IPC validada, SQLite y almacenamiento local administrado.
