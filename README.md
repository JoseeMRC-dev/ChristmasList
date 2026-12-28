# ChristmasList

Lista de regalos para los Reyes Magos. Web estática, sin instalación ni compilación.

## Añadir un regalo

Edita `regalos.json` y añade una línea:

```json
{ "nombre": "Nombre del artículo", "foto": "img/mi-foto.jpg", "enlace": "https://tienda.com/articulo" }
```

`foto` puede ser un archivo de la carpeta `img/` (recomendado) o la dirección de una imagen. Si falta o falla, sale el dibujo de un regalo.

## Verla en tu ordenador

`python3 -m http.server` y abre http://localhost:8000

## Colores

La paleta se elige en la etiqueta `<html>` de `index.html`: `data-paleta="ocaso"`, `"oasis"` o `"helada"`.
