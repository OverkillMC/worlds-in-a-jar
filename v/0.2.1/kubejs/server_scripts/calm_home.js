// Calm home. Set once per world, so a player who wants it harder can switch it back.
ServerEvents.loaded(event => {
  const saved = event.server.persistentData
  if (saved.getBooleanOr('jarworlds_calm_home', false)) return
  for (const rule of ['keep_inventory true', 'spawn_phantoms false', 'spawn_patrols false']) event.server.runCommandSilent(`gamerule ${rule}`)
  saved.putBoolean('jarworlds_calm_home', true)
})

// Monsters hurt you, not your base. TNT and machines of players still work.
// The mob_griefing rule stays on, because farming villagers and bartering piglins need it.
// NeoForge's own event is used because KubeJS only clears a copy of the block list.
NativeEvents.onEvent('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', event => {
  const by = event.explosion.indirectSourceEntity
  if (by && !by.isPlayer()) event.affectedBlocks.clear()
})
