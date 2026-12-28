# Эмблема «Петров»

Источник — изображение, предоставленное пользователем. Из него выделен верхний щит с буквой «П» и орнаментом; нижние надписи и внешний фон удалены встроенным imagegen. Темная заливка самого щита сохранена. За пределами эмблемы — прозрачность.

## Файлы

- `frontend/assets/brand/petrov-emblem-master.png` — обработанный оригинал.
- `petrov-emblem-192.png` — шапка, подвал и крупная иконка браузера.
- `petrov-emblem-32.png` — малая иконка вкладки.
- `petrov-emblem-180.png` — иконка Apple Touch.
- `petrov-emblem-512.png` — превью для метаданных.

В шапке знак отображается размером 56×56 CSS-пикселей, на мобильном экране — 44×44. Изображение не обрезается и не деформируется. Название компании набрано отдельно существующим шрифтом сайта. Файлы старой эмблемы сохранены для обратной совместимости.

Производные размеры подготовлены `scripts/prepare_brand_assets.ps1` средствами System.Drawing с сохранением альфа-канала.

## Промпт обработки (встроенный imagegen)

После выделения эмблемы выполнена корректировка буквы относительно оси самого щита: верхняя вершина → центральный шов → нижнее острие. Версия ссылок на изображения обновлена до `v=2`.

```text
Use case: background-extraction. Input image is the edit target, an existing Petrov furniture logo. Extract ONLY the upper heraldic shield emblem with the large Cyrillic П and its gold botanical ornament at bottom right. Remove entirely both lower text lines 'мебель на заказ' and 'Петров'. Remove the exterior black background and glow outside the shield, output a genuine transparent background. Preserve the shield's dark charcoal interior, exact gold metallic gradients, Cyrillic letter П, original outline and ornamental leaves faithfully; do not redesign, restyle or add anything. Center the complete emblem optically on a square canvas with a small even margin (approximately 5% each side); do not crop any gold leaves or shield edges. Sharp clean alpha edges, no halo, high quality master asset for website header and favicon.
```

## Промпт коррекции центровки (встроенный imagegen)

```text
Precise-object-edit of this existing logo. Correct ONLY the horizontal position of the gold Cyrillic letter П inside the shield. The shield's symmetry axis is the straight line through its top apex, its central dark seam, and bottom pointed tip (approximately x=626 on the current 1280px image). The letter is currently slightly too far LEFT: its top horizontal bar spans approximately x=348 to x=861, with midpoint 604.5. Translate the COMPLETE letter about 22 pixels RIGHT, keeping its shape, size, height, all serifs and gradients identical. After correction the exact midpoint between the left and right ends of the top horizontal bar must lie on the shield's central dark seam. Center relative to the SHIELD ONLY, not relative to the whole canvas or botanical ornament on the right. Do not shift the shield or ornament. Keep the exact existing shield outline, charcoal interior, gold colors, leaf ornament, transparent exterior, canvas dimensions and framing unchanged. No added text. This is a subtle alignment correction only.
```
