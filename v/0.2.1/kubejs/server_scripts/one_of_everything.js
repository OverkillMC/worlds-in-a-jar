// One lead ingot, one iron dust, one silicon: every recipe and every drop gives the same item.
// The list comes from tools/pack/unify.py. Recipes that turn out the same afterwards are left out.
const ONE = JSON.parse(JsonIO.readString('kubejs/config/materials.json'))
const LOSERS = Object.assign({}, ONE.replace, ONE.retired)      // in recipes both give way to the item we use
const TAG_OF = ONE.tag
const IN_BOOKS = new Set(ONE.in_books)
const RETIRED = new Set(ONE.retired_recipes)

// Many mods take the first item of a tag as their result, and one book doubles whatever the tag lets in: the losers leave their tags.
// One that a mod still hands out by itself turns into the winner in any crafting grid (jarworlds:pack/same).
ServerEvents.tags('item', event => {
    Object.keys(ONE.out_of_tag).forEach(tag => {
        event.remove(tag, ONE.out_of_tag[tag])
    })
})

ServerEvents.recipes(event => {
    let skip = { group: 1, category: 1, experience: 1, show_notification: 1, 'neoforge:conditions': 1, type: 1 }
    let outputs = /result|output/i

    // Same text for the same thing: letters of a pattern do not matter, a winner is the same as its tag.
    let name = v => TAG_OF[v] ? '#' + TAG_OF[v] : v
    let plain = v => {
        if (Array.isArray(v)) return '[' + v.map(plain).join() + ']'
        if (v && typeof v == 'object') {
            let keys = Object.keys(v).filter(k => !skip[k]).sort()
            if (keys.length == 1 && (keys[0] == 'item' || keys[0] == 'id')) return name(String(v[keys[0]]))
            if (keys.length == 1 && keys[0] == 'tag') return '#' + v.tag
            return '{' + keys.map(k => k + ':' + plain(v[k])).join() + '}'
        }
        return name(String(v))
    }
    let swap = v => {
        if (Array.isArray(v)) return v.map(swap)
        if (v && typeof v == 'object') {
            let copy = {}
            Object.keys(v).forEach(k => { copy[k] = swap(v[k]) })
            return copy
        }
        return typeof v == 'string' && LOSERS[v] ? LOSERS[v] : v
    }
    let part = (d, out) => plain(Object.fromEntries(Object.entries(d).filter(e => outputs.test(e[0]) == out)))

    // Crafting: what lies on the table. bag = the same things in any order, grid = in this place or mirrored, null when the place does not matter.
    let table = d => {
        if (d.key && Array.isArray(d.pattern)) {
            let rows = d.pattern.map(row => String(row).split('').map(c => c == ' ' ? '' : plain(d.key[c])))
            let empty = r => r.every(c => c == '')
            while (rows.length > 1 && empty(rows[0])) rows.shift()
            while (rows.length > 1 && empty(rows[rows.length - 1])) rows.pop()
            let wide = Math.max.apply(null, rows.map(r => r.length))
            rows.forEach(r => { while (r.length < wide) r.push('') })
            while (wide > 1 && rows.every(r => r[0] == '')) { rows.forEach(r => r.shift()); wide-- }
            while (wide > 1 && rows.every(r => r[r.length - 1] == '')) { rows.forEach(r => r.pop()); wide-- }
            let text = rows.map(r => r.join()).join('/'), mirrored = rows.map(r => r.slice().reverse().join()).join('/')
            let cells = []
            rows.forEach(r => r.forEach(c => { if (c != '') cells.push(c) }))
            return { bag: cells.sort().join(), grid: text < mirrored ? text : mirrored }
        }
        if (Array.isArray(d.ingredients)) return { bag: d.ingredients.map(plain).sort().join(), grid: null }
        return null
    }
    let meet = (a, b) => !a.table || !b.table || a.table.grid === null || b.table.grid === null || a.table.grid == b.table.grid
    let first = (id, type) => /^(jarworlds|overkill_[a-z]+):/.test(id) ? 0 : id.split(':')[0] == type.split(':')[0] ? 1 : 2

    let marks = new Set(Object.keys(LOSERS))
    Object.keys(LOSERS).forEach(l => marks.add(LOSERS[l]))
    Object.keys(TAG_OF).forEach(w => { marks.add(w); marks.add('#' + TAG_OF[w]) })
    let quoted = /"(#?[a-z0-9_.-]+:[a-z0-9_\/.-]+)"/g
    let seen = {}
    let changed = 0, gone = 0, retired = 0
    event.forEachRecipe({}, r => {
        let id = String(r.getId())
        if (id.startsWith('jarworlds:pack/same/')) return
        if (RETIRED.has(id) && !IN_BOOKS.has(id)) { r.remove(); retired++; return }
        let text = String(r.json)
        let hit = false, lost = false
        for (let m of text.matchAll(quoted)) {
            if (marks.has(m[1])) { hit = true; if (LOSERS[m[1]]) { lost = true; break } }
        }
        if (!hit) return
        let type = String(r.json.get('type').getAsString())
        let old = JSON.parse(text)
        let now = lost ? swap(old) : old
        let on = type == 'minecraft:crafting_shaped' || type == 'minecraft:crafting_shapeless' ? table(now) : null
        let key = on ? 'table ' + on.bag : type + part(now, false)
        ;(seen[key] = seen[key] || []).push({ r: r, id: id, type: type, now: now, lost: lost, table: on, rank: first(id, type) })
    })
    Object.keys(seen).forEach(key => {
        let same = seen[key].sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1))
        let kept = []
        same.forEach(x => {
            x.out = part(x.now, true)
            let made = x.now.result && x.now.result.id && name(String(x.now.result.id))
            let from = x.now.ingredients || (x.now.ingredient ? [x.now.ingredient] : [])
            // An item into itself, or the same things into the same result twice: gone. On a table and in a furnace only one result
            // can come out, so a changed recipe gives way there. Everywhere else, a sieve for one, several results are right.
            let self = x.lost && made && from.length > 0 && from.every(f => plain(f) == made)
            let one = x.table || /^minecraft:(smelting|blasting|smoking|campfire_cooking)$/.test(x.type)
            let double = kept.some(k => meet(k, x) && (k.out == x.out || one && x.lost))
            if (!IN_BOOKS.has(x.id) && (self || double)) { x.r.remove(); gone++; return }
            kept.push(x)
            if (x.lost) { x.r.remove(); event.custom(x.now).id(x.id); changed++ }
        })
    })
    console.info(`One of everything: ${changed} recipes changed, ${gone} doubles left out, ${retired} retired`)
})

// Of the blocks only those that can give such an item: with a rule for all 43,000 of them, the loot pages are made twice at each start of a world.
// Creatures, chests and all the rest stay whole, because mods add their own drops to them.
LootJS.modifiers(event => {
    event.addTableModifier(ONE.drop_tables.concat([/^[^:]+:(?!blocks\/).*$/])).modifyLoot('#c:hidden_from_recipe_viewers', stack => {
        let id = String(stack.id)                    // not the retired ones: a disk with things in it stays what it is
        let win = ONE.replace[id] || (ONE.drops.indexOf(id) >= 0 ? ONE.retired[id] : null)
        return win ? Item.of(win, stack.getCount()) : stack
    })
})
