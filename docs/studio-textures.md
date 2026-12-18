# Отделка в 3D-планировщике

Семь карт базового цвета созданы встроенным ImageGen. [Файлы WebP](../frontend/assets/textures/studio/) подготовлены через FFmpeg с качеством 91. [Образцы 160 × 160](../frontend/assets/textures/samples/) получены из новых и прежних материалов. Для финишей с общим рисунком цвет и блеск образца уточняются в `FinishPicker.js` и `materials.css`. Изображения служат для визуализации и не являются фотографиями образцов производителя.

| Файл | Назначение | Ширина повторения |
| --- | --- | --- |
| walnut.webp | Американский орех, мебель и стены | 1250 мм |
| ash.webp | Ясень, мебель и стены | 1200 мм |
| parquet.webp | Дубовая ёлочка, пол | 2900 мм |
| travertine.webp | Травертин, пол, стены и столешницы | 1800 мм |
| sage.webp | Шалфейная штукатурка, стены | 2600 мм |
| leather.webp | Кожа коньячного цвета и эспрессо | 480 мм |
| boucle.webp | Молочное букле | 550 мм |

Рогожка цвета петроль использует рисунок серой ткани. Оливковый и терракотовый МДФ используют базовый рисунок матового МДФ. Цвет задаёт `texturePresets` в `app.js`, рельеф и блеск настраиваются в `textures3d.js`. У кожи эспрессо тот же рисунок, что и у коньячной, с более тёмным тоном и чуть более выраженным блеском.

## Промпты для дерева, камня и штукатурки

К общему началу добавлен абзац для каждого файла.

Use case: photorealistic-natural. A production ready, seamlessly tileable square architectural PBR base color texture, pure flat orthographic scan at 90 degrees from directly above. Fill entire square frame edge-to-edge with a SINGLE flat continuous material. Perfectly diffuse even neutral studio light, zero lighting gradient, no shadows or specular reflection, no objects, no labels, no border, no scene, no perspective, no vignette. Seamless opposite edges. High fidelity real material surface.

### walnut.webp

Elegant rich medium chocolate American black walnut furniture veneer, straight vertical grain running TOP TO BOTTOM with a few soft, flowing long natural cathedral shapes. One unbroken premium slab 1.2 metres wide, fine alternating caramel and espresso lines, subtle warmth and finely resolved tiny pores, no knots and no plank seams.

### ash.webp

Single continuous piece of pale sandy beige European ash veneer, beautiful finely defined elongated espresso thin mineral grain lines with elongated cathedral pattern running VERTICALLY, light neutral flax tone, 1 metre across, smooth and contemporary, not whitewashed. No boards, no seams, no knots.

### parquet.webp

Natural honey oak herringbone parquet flooring texture. True repeating European 90 degree herringbone structure with rectangular wooden slats at 45 degrees, approximately 8-10 zigzags across. Subtle variations in tone between slats, fine wood grain aligned along each piece. Precise regular joinery, no gaps. Seamless unit cell of the pattern. Medium warm toasted biscuit tone.

### travertine.webp

A single large slab of creamy Roman travertine, vein cut horizontally, filled and honed. Beautiful refined subtle irregular bands of ivory, beige, sand and pale taupe, natural open pores with fine sediment layers, 1.8 metre across, no grout, no seams. High microdetail.

### sage.webp

Hand trowelled mineral limewash plaster wall in muted soft olive sage green grey. Subtle overlapping irregular clouds of slightly darker and lighter pigment and small fine sand particles, matte chalky tactile texture, area of 2.5 by 2.5 meters. Elegant contemporary luxurious wall finish, no distress, no cracks, no seams.

## Промпты для обивки

Общая часть для двух карт

Use case: photorealistic-natural. A single square seamless tileable PBR albedo texture of premium furniture upholstery. Flat orthographic macro scan of a 32 cm wide patch viewed perpendicular to surface, evenly diffuse neutral light, edge to edge, superb sharp fine detail. No lighting gradient, seams, folds, shadows, vignette, logos, text, frame or objects. Uniform scale and color across entire frame, tiles in all directions.

### leather.webp

Warm tobacco cognac full-grain aniline leather, rich saddle tan with deep caramel hues. Show the natural random fine pebbled grain with tiny pores, delicate irregular grain lines and subtle mottled color variation of genuine soft Italian cowhide. Supple and matte, no large creases, no distressing.

### boucle.webp

Soft ivory wool bouclé upholstery fabric with a dense field of tiny nubby curled yarn loops in natural warm cream and oatmeal, subtle slightly deeper beige glimpses in the fine weave between individual loops, luxurious furniture-grade wool. Approximately 110 to 150 loops across, tiny, varied, and realistic. No visible pattern or ribbing.
