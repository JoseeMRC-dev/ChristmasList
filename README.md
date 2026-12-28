# ChristamList

Lista de regalos para los Reyes Magos. Web estática, sin instalación ni compilación.

## Añadir un regalo

Edita `regalos.json` y añade una línea:

```json
{ "nombre": "Nombre del artículo", "foto": "img/mi-foto.jpg", "enlace": "https://tienda.com/articulo" }
```

`foto` puede ser un archivo de la carpeta `img/` (recomendado) o la dirección de una imagen. Si falta o falla, sale el dibujo de un regalo.

## Verla en tu ordenador

`python3 -m http.server` y abre http://localhost:8000

## Diseño

El diseño y la paleta se fijan en la etiqueta `<html>` de `index.html` (`data-diseno`, `data-paleta`).
`previa.js` añade la barra para compararlos: al elegir uno, borra ese archivo y su `<script>`.

| Diseño | Paletas |
| --- | --- |
| `noche` | `ocaso`, `oasis`, `helada` |
| `roscon` | `guinda`, `naranja`, `pistacho` |
| `papel` | `lacre`, `abeto`, `nieve` |
