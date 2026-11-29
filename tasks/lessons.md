# NY Workcafe — Lessons Learned

> Updated after every user correction. These rules prevent repeated mistakes.

---

## Format

Each lesson follows this structure:

```
### [Short title of the mistake]
- **What happened**: Brief description of the error
- **Root cause**: Why it happened
- **Rule**: The rule to follow going forward
```

---

## Lessons

### Fuente en cursiva sin precarga produce un salto de maquetación
- **What happened**: En la home, el h1 lleva una `<em>` en Instrument Serif itálica; solo se precargaban las fuentes normales y el cambio de fuente movía `.hook__body` (CLS 0,08).
- **Root cause**: La itálica llegaba tarde y su cambio de métricas recolocaba el título.
- **Rule**: Precarga cada archivo de fuente que se use en el primer pantallazo (incluida la itálica). Probar tipos de reserva con `size-adjust` empeoró el CLS (0,36); medir antes de dejarlos.

### Imágenes de marca sin redimensionar en el header
- **What happened**: `logo.png` (5380x3930, 513 KB) se cargaba en cada página para pintarlo a 66 px y competía con la imagen LCP.
- **Rule**: Usa derivados dimensionados (`logo-400.png`, 300 px) en header, footer y favicon; deja el original solo para JSON-LD.

### Safari de macOS no enfoca enlaces con Tab
- **What happened**: Dos tests de foco por teclado fallaban solo en webkit.
- **Rule**: En tests de webkit usar `Alt+Tab` para recorrer enlaces; no es un fallo del sitio.
