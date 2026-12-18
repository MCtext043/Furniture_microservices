# Изображения главной страницы

Три самостоятельные визуализации интерьеров созданы встроенным ImageGen для галереи. Они не подтверждают выполнение заказов мастерской. Итоговые WebP лежат в [frontend/assets/interiors](../frontend/assets/interiors/). Для конвертации PNG использован FFmpeg с параметрами `-c:v libwebp -quality 88 -compression_level 6`. Редактировать фотографии для смены текста не требуется, все подписи находятся в HTML.

## Промпты

Для каждого изображения использован общий текст и один абзац с описанием комнаты.

Use case: photorealistic-natural. A single full-bleed high-end editorial interior photograph for a bespoke contemporary Russian cabinetry studio homepage, wide landscape 16:9 horizontal composition. No text, graphics, framing, branding or people. Exquisite tactile design, refined warm minimalist Italian aesthetic, shot on a professional architectural tilt-shift 32mm lens at chest level with perfectly straight verticals. Asymmetrical composition critical: left third of the entire photo is a very dark shadowed broad walnut wall or tall brown cabinetry at close range with subtle real wood grain in deep natural shadow (for copy to be added later), seamlessly integrated in the room. Strong visual focus in right two thirds. Golden late afternoon daylight enters from far right creating dramatic long angled sunlight and shadows, bright cream highlights and rich espresso lows, lush realistic materials, like an AD magazine spread, analog filmic contrast.

### [kitchen.webp](../frontend/assets/interiors/kitchen.webp)

Subject: a jaw-dropping bespoke walnut and travertine kitchen. At middle right, beautiful thick softly rounded pale veined stone countertop island with a finely fluted dark walnut curved base, two sculptural dark bentwood stools with oat upholstered seats visible in foreground. A large minimalist glowing ivory opaline saucer pendant hangs from ceiling above the island. A dark ceramic vase holding airy sculptural green olive branches on the island catches light. Behind it is an exquisite wall of floor-to-ceiling flat warm walnut cabinets framing a broad illuminated cream stone backsplash niche with a thin shelf and minimal artisan pottery and brushed brass tap. Window sliver and sheer sunlit linen on far right, parquet flooring. Let the island, pendant and light sing. No clutter.

### [living.webp](../frontend/assets/interiors/living.webp)

Subject: an elegant custom living room with wall length floating warm walnut sideboard and softly lit built-in asymmetrical open bookcase with sparse art books, handmade ceramics. A large abstract cream artwork. Low curved ivory boucle sofa and round dark coffee table with small sculptural vase in right foreground. Sheer curtains with window at far right. Warm, inviting and luxurious.

### [bedroom.webp](../frontend/assets/interiors/bedroom.webp)

Subject: a calm bespoke modern bedroom with perfectly fitted walnut wardrobes, beautiful long narrow handles, a soft neutral linen double bed in the right half with airy rumpled ivory covers, a paneled walnut headboard wall with subtle integrated shelf lighting and built-in floating nightstand with sculptural glass lamp, one large paper pendant overhead. Sheer linen curtains and a sunbeam on the right. Calm, elegant, restful.
