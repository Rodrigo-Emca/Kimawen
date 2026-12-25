# Guía de Estilo de Interfaz (UI) — Kimawen (*Cozy Soft-Pixel · Madera y Pergamino*)

Documento maestro de dirección visual y normalización de paleta para todas las pantallas, modales, inventarios, libros y paneles de interfaz de **Kimawen**.

---

## 1. Estética General

- Estilo de fantasía acogedora (*cozy RPG*), inspirado en artesanía de **madera, cuero y papel pergamino**.
- Ilustración cálida, limpia y con sombreado suave (*soft shading*).
- **Regla estricta de contornos:** **sin contornos en negro puro (`#000000`)**; usar siempre marrón muy oscuro o sepia profundo (`#3A2314` / `#2B1E1B`) para líneas, marcos y sombras de texto.

---

## 2. Paleta Oficial Normalizada (Tokens CSS)

| Rol | Token CSS | Color Hex | Uso principal |
| :--- | :--- | :---: | :--- |
| **Madera base** | `--ui-wood-base` | `#5C3B24` | Marcos principales, cabeceras, botones de madera, badges numéricos |
| **Madera sombra / bisel** | `--ui-wood-dark` | `#3A2314` | Contornos, biseles oscuros, bordes de marcos y separadores |
| **Madera luz / veta cálida** | `--ui-wood-light` | `#7A5134` | Realces superiores, vetas cálidas, encabezados secundarios |
| **Pergamino base clara** | `--ui-parchment-base` | `#EFE2C6` | Fondos internos de paneles, hojas del libro, contenedores de grilla |
| **Pergamino sombra suave** | `--ui-parchment-shade` | `#DFCCA6` | Bordes interiores de hojas, cajas de resumen, sombras cálidas |
| **Casilla vacía (slot)** | `--ui-slot-bg` | `#E2CEAB` | Fondo de casilleros vacíos en Mochila y Cofre |
| **Borde interior casilla** | `--ui-slot-border` | `#A67C52` | Marco fino de madera en cada slot de inventario |
| **Brillo biselado casilla** | `--ui-slot-highlight` | `#F7EFE0` | Brillo sutil en las esquinas biseladas de cada casillero |
| **Acento activo / principal** | `--ui-accent-gold` | `#E5B567` | Pestaña activa, botón principal, barras de stats base |
| **Borde acento activo** | `--ui-accent-gold-border` | `#8A5A2B` | Contorno cálido en pestañas y botones dorados activos |
| **Pestaña inactiva** | `--ui-tab-inactive` | `#4A2F1D` | Pestañas y botones secundarios sobre cabecera de madera |
| **Texto oscuro (sobre pergamino)** | `--ui-ink-dark` | `#332012` | Títulos y cuerpo principal sobre fondos `#EFE2C6` / `#E2CEAB` |
| **Texto claro (sobre madera)** | `--ui-ink-light` | `#FDF6E7` | Títulos en cabeceras de madera, pestañas y badges numéricos |
| **Texto secundario (oscuro)** | `--ui-ink-muted-dark` | `#D2C0A5` | Subtítulos y pistas sobre madera oscura |
| **Texto secundario (claro)** | `--ui-ink-muted-light` | `#6E523A` | Subtítulos, descripciones y pistas sobre pergamino |
| **Botánica · Hoja base** | `--ui-leaf-base` | `#5E8A45` | Enredaderas y hojas discretas en esquinas superiores |
| **Botánica · Luz en hojas** | `--ui-leaf-light` | `#8CB35E` | Brillos suaves en follaje y segmentos positivos de bonus |
| **Botánica · Flor rosa** | `--ui-flower-pink` | `#E8A598` | Pequeños acentos florales en esquinas superiores |
| **Botánica · Flor crema** | `--ui-flower-cream` | `#F5E6C4` | Flores diminutas y detalles luminosos en esquinas |

---

## 3. Bordes, Marcos y Contenedores

- **Ventanas principales:** Marcos de madera con bordes redondeados suaves (`border-radius: 10px` a `12px`), remate interior fino en tono crema/dorado y una sombra proyectada sutil sobre el fondo del juego desenfocado.
- **Alineación en vistas duales (Mochila + Cofre):** La cabecera superior de ambos paneles (fila de título/icono + barra de pestañas o filtros/búsqueda) debe mantener exactamente la **misma altura** para que las áreas de pergamino arranquen alineadas horizontalmente.
- **Separación interna:** Las grillas no flotan sobre un fondo liso; se apoyan sobre una ilustración tenue o semi-integrada del contenedor (por ejemplo, la mochila de cuero abierto detrás de la grilla de cada bolsillo, o el interior de madera del cofre con sacos y paños en los bordes detrás de la grilla `12×8`).
- **Casillas (slots):** Cuadrados redondeados (`border-radius: 4px`) con esquinas biseladas en sus 4 ángulos para dar sensación de marco físico. Mostrar solo el ícono del objeto y un badge numérico pequeño en la esquina (`#5C3B24` con texto `#FDF6E7`); evitar textos largos recortados dentro del casillero.

---

## 4. Decoración con Plantas y Detalles

- Agregar pequeñas **enredaderas, hojas y brotes discretos** únicamente en las **esquinas superiores exteriores** de los marcos de madera (sin invadir la zona de la grilla ni los botones).
- Opcional: una flor pequeña o un par de hojas sueltas en la esquina superior derecha del panel de la mochila para reforzar el tono naturalista y cálido del mundo.
