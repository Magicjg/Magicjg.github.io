# Créditos y atribuciones

AJ · Personal Projects Suite. Copyright (c) 2023 Alan Juarez según [LICENSE](LICENSE). Inventario informativo para [las aplicaciones web](LICENSING.md). Cada componente conserva su propio aviso y condiciones. Este índice no reemplaza los textos completos.

## Componentes alojados en el sitio

| Componente | Autor o proyecto y condiciones | Texto conservado |
|---|---|---|
| Marked 18.4.4 | [Marked](https://github.com/markedjs/marked) · MIT y avisos incluidos | [Licencia y atribuciones](studios/vendor/marked-LICENSE.txt) |
| JSZip 3.10.1 | Stuart Knightley y colaboradores · MIT o GPL-3.0-or-later | [Ambas alternativas](merge/vendor/jszip-LICENSE.markdown.txt) |
| pdf-lib 1.17.1 | Andrew Dillon · MIT | [Licencia](merge/vendor/pdf-lib-LICENSE.md.txt) |
| PDF.js / pdfjs-dist 6.5.438 | Mozilla y colaboradores · Apache-2.0 | [Licencia](merge/vendor/pdfjs-dist-LICENSE.txt) |
| ExcelJS 4.4.0 | Guyon Roche · MIT | [Licencia](sheets/vendor/exceljs-LICENSE.txt) |
| Papa Parse 5.7.2 | Matthew Holt · MIT | [Licencia](sheets/vendor/papaparse-LICENSE.txt) |
| qrcode-generator 2.0.4 | Kazuhiko Arase · MIT | [Licencia](qr/vendor/LICENSE.txt) |
| diff / jsdiff 9.0.0 | Kevin Decker y colaboradores · BSD-3-Clause | [Licencia](textdiff/vendor/LICENSE) |
| CodeMirror 5.65.20 | Marijn Haverbeke y colaboradores · MIT | [Licencia](studio/vendor/LICENSE) |
| xmllint-wasm 5.3.0 | libxml y libxml.js · MIT | [COPYING](validator/vendor/COPYING) |
| Ajv 8.20.0 y ajv-formats 3.0.1 | Evgeny Poberezkin · MIT | [Ajv](validator/vendor/ajv-LICENSE.txt), [formatos](validator/vendor/ajv-formats-LICENSE.txt) |
| Dependencias de Ajv | fast-deep-equal 3.1.3 y json-schema-traverse 1.0.0 · MIT. fast-uri 3.1.9 · BSD-3-Clause | [Comparación](validator/vendor/fast-deep-equal-LICENSE.txt), [recorrido](validator/vendor/json-schema-traverse-LICENSE.txt), [URI](validator/vendor/fast-uri-LICENSE.txt) |
| ONNX Runtime Web 1.22.0 | Microsoft · MIT y avisos adicionales | [Licencia](cut/vendor/ORT-LICENSE.txt), [avisos](cut/vendor/ORT-NOTICES.txt) |
| U²-Net pequeño, versión ONNX | Xuebin Qin y colaboradores, conversión distribuida por rembg · Apache-2.0 según documentación local | [Procedencia](cut/vendor/README.md), [licencia](cut/vendor/U2NET-LICENSE.txt) |
| qpdf 12.2.0 y @neslinesli93/qpdf-wasm 0.3.1 | Proyecto qpdf · Apache-2.0. Tommaso Pifferi · ISC | [qpdf](shield/vendor/qpdf-LICENSE.txt), [WASM](shield/vendor/LICENSE), [origen](shield/vendor/README.md) |
| @breezystack/lamejs 1.2.7 | [LAME](https://lame.sourceforge.io/) y [lamejs, fuente de esta revisión](https://github.com/shijinyu/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) · LGPL-3.0 declarada por el paquete | [Aviso](audio/vendor/LICENSE), [LGPL](audio/vendor/LGPL.txt), [GPL](audio/vendor/GPL.txt) |

El [anexo de avisos](sheets/vendor/THIRD-PARTY.txt) incluye los componentes integrados en las compilaciones de ExcelJS y Ajv. El componente uuid de la distribución web se actualizó a 11.1.1.

## Radar y servicios

- El navegador solicita [Supabase JS 2.120.0](https://www.npmjs.com/package/@supabase/supabase-js/v/2.120.0) y [Bootstrap CSS 5.3.0-alpha1](https://www.npmjs.com/package/bootstrap/v/5.3.0-alpha1) desde jsDelivr. Ambos paquetes declaran MIT. Las funciones de servidor importan Supabase JS por esm.sh con versión declarada en el código del servidor.
- Las funciones de notificación importan [web-push 3.6.7](https://www.npmjs.com/package/web-push/v/3.6.7), MPL-2.0. La fuente [Source Code Pro](https://github.com/adobe-fonts/source-code-pro/blob/release/LICENSE.md) se solicita a Google Fonts bajo SIL OFL 1.1.
- WeatherStudio utiliza [Open-Meteo](https://open-meteo.com/) con datos de calidad del aire de [CAMS](https://atmosphere.copernicus.eu/) y geocodificación de [GeoNames](https://www.geonames.org/). Datos bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se traducen las condiciones, se redondean valores y se generan gráficos. Uso no comercial de la API gratuita.
- [Frankfurter](https://frankfurter.dev/) proporciona las tasas de referencia de CurrencyForge y la conversión estimada de GameRadar. [CheapShark](https://apidocs.cheapshark.com/) proporciona los datos de ofertas y mínimos históricos de GameRadar. Los enlaces de compra pasan por su servicio de redirección.
- GitHub Pages, Google, Supabase, Mercado Libre, los servicios de notificaciones y Cloudflare son proveedores externos con términos propios. El uso de sus nombres identifica integraciones. Sus marcas no pertenecen a AJ.

## Antes de redistribuir una versión

Verificar avisos de dependencias transitivas, binarios y pesos de modelos, así como la disponibilidad del código fuente correspondiente cuando proceda. Conservar las atribuciones completas en las distribuciones derivadas. No asumir que el inventario de un paquete cubre imágenes, ejemplos y recursos de marca.

## Tipografía de AJ

Inter © 2016 The Inter Project Authors y JetBrains Mono © 2020 The JetBrains Mono Project Authors. Subconjuntos latinos variables de Fontsource 5.3.2 y 5.3.1 respectivamente. SIL Open Font License 1.1. Conservar los textos de [Inter](brand/fonts/inter-LICENSE.txt) y [JetBrains Mono](brand/fonts/jetbrains-mono-LICENSE.txt).

## Componentes con código fuente disponible

AudioStudio carga lamejs 1.2.7 como módulo separado. La [fuente correspondiente](https://github.com/shijinyu/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) incluye las instrucciones de compilación. Para probar una modificación en una copia local de la suite, sustituye audio/vendor/lamejs.js por el módulo compatible y sirve la carpeta mediante HTTP. Se conservan los derechos de modificación y depuración de esa biblioteca bajo su licencia.

ImageCut utiliza la [distribución ONNX de rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) del [proyecto U²-Net](https://github.com/xuebinqin/U-2-Net). La atribución y la licencia acompañan al componente.
