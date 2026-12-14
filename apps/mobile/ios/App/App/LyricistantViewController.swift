import UIKit
import WebKit
import Capacitor

class LyricistantViewController: CAPBridgeViewController {

    // When an iPad app runs on a Mac, macOS shrinks its whole UI to 77% so iPad-sized text lands near
    // Mac-sized text. The web UI is already sized for desktops (it's the same one the Electron app
    // uses), so that shrink just makes it too small. Zooming the page by the inverse undoes it.
    private static let iOSAppOnMacScale: CGFloat = 0.77

    // The editor turns autocorrect on for the iOS keyboard's benefit. On a Mac, that only feeds
    // predictions into iPadOS's hardware-keyboard shortcut bar, so turn it back off there. The editor
    // sets the attribute after it mounts, so keep watching for it rather than fixing it once.
    private static let disableEditorAutocorrectScript = """
        (() => {
          const disable = () => document
            .querySelectorAll('.cm-content:not([autocorrect="off"])')
            .forEach((element) => element.setAttribute('autocorrect', 'off'));
          disable();
          new MutationObserver(disable).observe(document.documentElement, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['autocorrect'],
          });
        })();
        """

    override func viewDidLoad() {
        super.viewDidLoad()

        bridge?.registerPluginInstance(FilesPlugin())
        bridge?.registerPluginInstance(CloudSyncPlugin())
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()

        if ProcessInfo.processInfo.isiOSAppOnMac, let webView {
            adjustForMac(webView)
        }
    }

    private func adjustForMac(_ webView: WKWebView) {
        webView.pageZoom = 1 / Self.iOSAppOnMacScale

        // iPadOS shows a shortcut bar along the bottom of the window whenever text is edited with a
        // hardware keyboard, which on a Mac is always. Without buttons or predictions, it has nothing
        // to show. WebKit asks the web view for this item while editing, so clearing it there is enough.
        webView.inputAssistantItem.leadingBarButtonGroups = []
        webView.inputAssistantItem.trailingBarButtonGroups = []

        webView.configuration.userContentController.addUserScript(
            WKUserScript(
                source: Self.disableEditorAutocorrectScript,
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
        )
    }
}
