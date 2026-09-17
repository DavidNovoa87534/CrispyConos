# Crispy Conos — Arqueo de caja

Módulo independiente de arqueo de caja, diseñado para integrarse sin modificar el flujo de ventas existente.

## Uso

Abre `index.html` en un navegador o publícalo como sitio estático (por ejemplo, GitHub Pages).

Incluye:

- Conteo por unidad para billetes y monedas; los subtotales se calculan automáticamente.
- Consignaciones para Crispy 1, 2, 3 y 4.
- Totales consolidados en tiempo real.
- Vista de impresión/foto con los valores registrados, efectivo y consignaciones agrupados.
- Validación de enteros iguales o mayores que cero.
- Diseño táctil y adaptable a celular, tableta y escritorio.

## Publicarlo en GitHub

1. Crea un repositorio nuevo y vacío en GitHub.
2. Desde esta carpeta, asocia el repositorio y publícalo:

   ```bash
   git commit -m "Agrega módulo de arqueo de caja"
   git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
   git push -u origin main
   ```

3. Para tener un enlace público, ve a **Settings → Pages**, selecciona la rama `main` y la carpeta `/ (root)`.
