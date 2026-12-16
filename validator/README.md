# XSDocValidator web

La página xsdocvalidator.html funciona en un servidor estático con módulos JavaScript y WebAssembly. El navegador lee archivos UTF-8 y valida cada documento de forma local. No descarga esquemas remotos. Carga las dependencias en el mismo lote o incluye las XSD en un ZIP. Si hay varios esquemas raíz se intenta encontrar uno válido. Selecciona el principal explícitamente para exigir un contrato concreto.

Los proyectos web incluyen los textos de todos los documentos y esquemas. Son independientes de los proyectos de Windows. El reporte JSON puede contener valores de los documentos. El motor XML no admite DOCTYPE ni XSD 1.1. Los mensajes nativos pueden aparecer en inglés. La versión web valida el contenido sin reintentar con espacios normalizados.

## Dependencias locales

- xmllint-wasm 5.3.0, módulos para navegador y xmllint.wasm en vendor.
- JSZip 3.10.1 compartido con MergeMasterPDF.
- Ajv 8.20.0 y ajv-formats 3.0.1, fast-uri 3.1.9, fast-deep-equal 3.1.3, json-schema-traverse 1.0.0. Draft 7, 2019-09 y 2020-12 (predeterminado). Para reconstruir vendor/ajv.mjs usa esbuild 0.28.2 con --bundle --format=esm --minify --target=es2020 --legal-comments=inline y esta entrada.

```js
export {default as Ajv} from "ajv";
export {default as Ajv19} from "ajv/dist/2019";
export {default as Ajv20} from "ajv/dist/2020";
export {default as formats} from "ajv-formats";
```
