# 🛒 Shopping Cart — NY Workcafe

## Objetivo
Implementar un carrito de compras funcional en todas las páginas de producto, con checkout via WhatsApp.

## Arquitectura

### Flujo del usuario
1. **Páginas de producto** → Botón "Agregar al carrito" en cada ítem
2. **Ícono flotante del carrito** → Siempre visible (badge con contador)
3. **Panel lateral del carrito** (slide-in drawer) → Ver/editar productos seleccionados
4. **Checkout** → Genera mensaje automático para WhatsApp con lista de productos + total

### Componentes a crear
- `assets/js/cart.js` — Lógica completa del carrito (localStorage)
- Estilos del carrito en `assets/css/styles.css` (append)
- Botones "Agregar al carrito" en todas las páginas de producto
- Actualizar `components.js` para incluir el ícono del carrito en el header

### Páginas a actualizar
- [x] `bebidas-calientes.html`
- [x] `bebidas-frias.html`
- [x] `bebidas-saludables.html`
- [x] `sodas-saborizadas.html`
- [x] `jugos-naturales.html`
- [x] `brunch.html`
- [x] `panaderia.html`
- [x] `reposteria.html`

## Pasos

- [ ] 1. Crear `assets/js/cart.js` con toda la lógica del carrito
- [ ] 2. Agregar estilos del carrito a `styles.css`
- [ ] 3. Actualizar `components.js` para agregar el ícono carrito al header
- [ ] 4. Actualizar `bebidas-calientes.html` — agregar botones
- [ ] 5. Actualizar `bebidas-frias.html`
- [ ] 6. Actualizar `bebidas-saludables.html`
- [ ] 7. Actualizar `sodas-saborizadas.html`
- [ ] 8. Actualizar `jugos-naturales.html`
- [ ] 9. Actualizar `brunch.html`
- [ ] 10. Actualizar `panaderia.html`
- [ ] 11. Actualizar `reposteria.html`
- [ ] 12. Verificar en browser que todo funciona end-to-end
