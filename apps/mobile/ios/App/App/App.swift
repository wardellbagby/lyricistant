import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea(.container)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
        .commands {
            CommandGroup(replacing: .appInfo) {
                Button("About Lyricistant") { sendMenuCommand("open-about") }
            }
            CommandGroup(replacing: .appSettings) {
                Button("Settings…") { sendMenuCommand("open-prefs") }
                    .keyboardShortcut(",", modifiers: .command)
            }
            CommandGroup(replacing: .newItem) {}
            CommandGroup(replacing: .undoRedo) {
                Button("Undo") { sendMenuCommand("undo") }
                    .keyboardShortcut("z", modifiers: .command)
                Button("Redo") { sendMenuCommand("redo") }
                    .keyboardShortcut("z", modifiers: [.command, .shift])
            }
        }
    }
}

private func sendMenuCommand(_ command: String) {
    NotificationCenter.default.post(name: .menuCommandRequested, object: command)
}

extension Notification.Name {
    static let menuCommandRequested = Notification.Name("menuCommandRequested")
}
