// Guide books still show the item of their own mod. This line says which one the pack uses instead.
const MATERIALS = JSON.parse(JsonIO.readString('kubejs/config/materials.json'))
const TWINS = Object.assign({}, MATERIALS.replace, MATERIALS.retired)

ItemEvents.modifyTooltips(event => {
    Object.keys(TWINS).forEach(id => {
        // Only names here: at this moment the game cannot make item stacks yet.
        if (Item.exists(id) && Item.exists(TWINS[id])) {
            event.add(id, [Text.gray(Text.translate('In this pack: %s', Text.translate(Item.getItem(TWINS[id]).getDescriptionId())))])
        }
    })
})

// The way from such an item to ours is only for what a mod hands out by itself. No page of its own.
RecipeViewerEvents.removeRecipes(event => {
    event.remove(Object.keys(MATERIALS.replace).map(id => 'jarworlds:pack/same/' + id.replace(':', '/')))
})
