// Ender IO greets every join with a warning and has no setting for it. Known, and our updater copies the worlds before each change.
if (Platform.isClientEnvironment()) {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ClientChatReceivedEvent$System', event => {
        if (String(event.getMessage().getString()).startsWith('[Warning] Ender IO is in alpha')) event.setCanceled(true)
    })
}
