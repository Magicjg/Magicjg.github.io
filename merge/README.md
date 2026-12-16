# MergeMasterPDF web

Página independiente en /mergemasterpdf.html. Se sirve por HTTP desde la raíz del sitio. No usa Supabase ni requiere cuenta. El editor adapta las operaciones de core/pdf_tools.py y el agrupamiento de core/file_manager.py de [MergeMasterPDF](https://github.com/Magicjg/MergeMasterPDF).

- La selección limita la descarga. Sin selección se exportan todas las páginas visibles.
- Guardar proyecto genera un .merge.zip con project.json y los originales de los documentos activos. Puede contener páginas eliminadas. Para compartir el resultado usa Descargar PDF. Este formato es exclusivo del editor web.
- El modo comprimido rasteriza a JPEG. El modo normal copia las páginas y conserva el texto. No se garantiza conservar formularios, marcadores ni firmas digitales.
- Los archivos protegidos con contraseña no se admiten. El tamaño máximo depende de la memoria del navegador. Cierra o vacía el editor para descartar la sesión.
- La descarga para Windows enlaza a la última versión publicada en GitHub.

## Dependencias

Distribuciones locales sin CDN en vendor, con sus licencias. pdf-lib 1.17.1 (dist/pdf-lib.min.js) para generar PDF, JSZip 3.10.1 (dist/jszip.min.js) para proyectos y descargas y pdfjs-dist 6.5.438 (legacy/build/pdf.min.mjs y pdf.worker.min.mjs) para renderizar. Actualiza los dos módulos de PDF.js juntos.

Las vistas se renderizan en canvas sin visor interactivo, gestor de scripting ni capa XFA. No se distribuyen los módulos opcionales sandbox o renderer. El modo normal no sanea documentos ni garantiza la eliminación de acciones o adjuntos.
