Run build_spritesheets.bat (existing launcher) to build both categories.
--category furniture or --category food selects one category.
--rebuild repacks; --validate checks metadata and pixels.
Furniture: existing KG{id}@2x.png sources and animation JSON; max 120px.
Food: assets/food/food_description.json, application.food; FD{id}@2x.png,
FD{id}-2x.png or FD{id}.png. Original dimensions preserved.
Output: assets/{category}/spritesheets, separate manifests, 2048px pages.
Food page names spritesheet_food_N; frame names FD{id}-2x.
Food registry application.food_atlas_list lists generated page names.
Runtime food loader migration is not included; existing game references old paths.
Keep original source files and manifests. Each category builds independently.
