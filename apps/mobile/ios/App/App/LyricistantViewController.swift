import GameController
import UIKit
import WebKit
import Capacitor

class LyricistantViewController: CAPBridgeViewController {

    // When an iPad app runs on a Mac, macOS shrinks its whole UI to 77% so iPad-sized text lands near
    // Mac-sized text. The web UI is already sized for desktops (it's the same one the Electron app
    // uses), so that shrink just makes it too small. Zooming the page by the inverse undoes it.
    private static let iOSAppOnMacScale: CGFloat = 0.77

    // iPadOS's hardware-keyboard shortcut bar shows typing predictions for any text field that has
    // autocorrect or spellcheck on, which every field but the editor does by default (and the editor
    // turns autocorrect on for the iOS keyboard's benefit). That brings the bar back while typing in,
    // say, the notebook's search field, so turn both off in every field while a hardware keyboard is
    // in use. Fields come and go and the editor sets its attributes after it mounts, so keep watching
    // rather than fixing it once. The original values are kept to restore for the on-screen keyboard.
    private static func textPredictionsScript(disabled: Bool) -> String {
        """
        (() => {
          window.setTextPredictionsDisabled ??= (() => {
            const off = { autocorrect: 'off', spellcheck: 'false' };
            const originals = new Map();
            const disable = () => document
              .querySelectorAll('input, textarea, [contenteditable]')
              .forEach((element) => {
                Object.entries(off).forEach(([name, value]) => {
                  const current = element.getAttribute(name);
                  if (current === value) return;
                  originals.set(element, { ...originals.get(element), [name]: current });
                  element.setAttribute(name, value);
                });
              });
            const observer = new MutationObserver(disable);
            return (disabled) => {
              observer.disconnect();
              if (disabled) {
                disable();
                observer.observe(document.documentElement, {
                  subtree: true,
                  childList: true,
                  attributes: true,
                  attributeFilter: Object.keys(off),
                });
                return;
              }
              originals.forEach((attributes, element) => {
                Object.entries(attributes).forEach(([name, value]) => {
                  if (value === null) element.removeAttribute(name);
                  else element.setAttribute(name, value);
                });
              });
              originals.clear();
            };
          })();
          window.setTextPredictionsDisabled(\(disabled));
        })();
        """
    }

    // Zooms the page through its viewport rather than WKWebView.pageZoom. On iOS, pageZoom draws the
    // page larger without shrinking the layout viewport, so a page sized to the window (as this one
    // is) overflows it and scrolls, and media queries see a different width than the page is laid
    // out in. Leaving out the viewport's width makes WebKit lay the page out at the window's width
    // divided by the scale instead, so the zoomed page fits the window exactly.
    private static func viewportScript(scale: CGFloat) -> String {
        """
        (() => {
          const viewport = document.querySelector('meta[name="viewport"]');
          if (viewport) {
            viewport.content = 'initial-scale=\(scale), minimum-scale=\(scale), '
              + 'maximum-scale=\(scale), user-scalable=no, viewport-fit=cover';
          }
        })();
        """
    }

    private var pageLoadObservation: NSKeyValueObservation?

    override func viewDidLoad() {
        super.viewDidLoad()

        bridge?.registerPluginInstance(FilesPlugin())
        bridge?.registerPluginInstance(CloudSyncPlugin())

        NotificationCenter.default.addObserver(
            forName: .menuCommandRequested,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let command = notification.object as? String else { return }
            self?.webView?.evaluateJavaScript(
                "window.rendererDelegate.send('\(command)');"
            )
        }
    }

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        if ProcessInfo.processInfo.isiOSAppOnMac {
            return MacWebView(frame: frame, configuration: configuration)
        }
        if UIDevice.current.userInterfaceIdiom == .pad {
            return PadWebView(frame: frame, configuration: configuration)
        }
        return super.webView(with: frame, configuration: configuration)
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()

        if ProcessInfo.processInfo.isiOSAppOnMac, let webView {
            adjustForMac(webView)
        } else if let webView = webView as? PadWebView {
            adjustForPad(webView)
        }
    }

    private func adjustForPad(_ webView: PadWebView) {
        for name in [Notification.Name.GCKeyboardDidConnect, .GCKeyboardDidDisconnect] {
            NotificationCenter.default.addObserver(
                self,
                selector: #selector(hardwareKeyboardChanged),
                name: name,
                object: nil
            )
        }
        // A keyboard that's already connected can be reported before the page is there to be told.
        pageLoadObservation = webView.observe(\.isLoading) { [weak self] webView, _ in
            if !webView.isLoading {
                self?.hardwareKeyboardChanged()
            }
        }
    }

    @objc private func hardwareKeyboardChanged() {
        guard let webView else { return }
        webView.evaluateJavaScript(
            Self.textPredictionsScript(disabled: GCKeyboard.coalesced != nil)
        )
        webView.reloadInputViews()
    }

    private func adjustForMac(_ webView: WKWebView) {
        // iOS 26 adds a scroll edge effect along the top of the web view's scroll view, over its top
        // safe area. A Mac window still has a 20pt one for the iPad's status bar, so the effect showed
        // as a strip along the top of every screen that lit up under the pointer and swallowed clicks
        // meant for the page. The page never scrolls that scroll view, so the effect has no use here.
        if #available(iOS 26.0, *) {
            webView.scrollView.topEdgeEffect.isHidden = true
        }

        webView.configuration.userContentController.addUserScript(
            WKUserScript(
                source: Self.viewportScript(scale: 1 / Self.iOSAppOnMacScale),
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
        )

        // iPadOS shows a shortcut bar along the bottom of the window whenever text is edited with a
        // hardware keyboard, which on a Mac is always. Without buttons (see MacWebView's
        // inputAssistantItem) or predictions, it has nothing to show.
        webView.configuration.userContentController.addUserScript(
            WKUserScript(
                source: Self.textPredictionsScript(disabled: true),
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
        )
    }
}

/// The web view used when the app runs on a Mac.
private class MacWebView: WKWebView {
    /// The view UIKit wraps each of a scroll view's macOS scrollers in on a Mac.
    private static let scrollerContainerClass: AnyClass? = NSClassFromString("_UIScrollerImpContainerView")

    private var lastScrollerSweep = Date.distantPast

    private let emptyInputAssistantItem = EmptyInputAssistantItem()

    /// The buttons of iPadOS's hardware-keyboard shortcut bar, which a Mac shows along the bottom of the
    /// window. WebKit puts its form controls (previous and next field) back into this item each time a
    /// field gains focus, so emptying the web view's own item once only lasts until the first focus.
    /// This item ignores them instead.
    override var inputAssistantItem: UITextInputAssistantItem { emptyInputAssistantItem }

    /// UIKit still gives the window a 20pt top safe area for the iPad's status bar, though a Mac has
    /// none and the window's title bar sits outside of the app's views. WebKit passes it on to the page
    /// as `env(safe-area-inset-top)`, which the page pads itself by, leaving an empty bar along the top
    /// of every screen. Nothing covers any part of the web view on a Mac, so report no safe area.
    override var safeAreaInsets: UIEdgeInsets { .zero }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        hideScrollers()
        return super.hitTest(point, with: event)
    }

    /// Hides the scrollers of the page's scrolling areas, which the iOS app never shows.
    ///
    /// WebKit gives each one its own scroll view and turns off its scroll indicators, as the page's
    /// CSS asks. On a Mac, though, UIKit also gives every scroll view macOS scrollers, which ignore
    /// that and appear whenever the area scrolls. There's no public way to turn those off, so hide the
    /// views that hold them. This runs as the pointer moves over the page, so an area's scrollers are
    /// hidden before it can be pointed at to scroll.
    private func hideScrollers() {
        guard
            let containerClass = Self.scrollerContainerClass,
            Date().timeIntervalSince(lastScrollerSweep) > 0.25
        else { return }
        lastScrollerSweep = Date()

        func hide(in view: UIView) {
            for subview in view.subviews {
                if subview.isKind(of: containerClass) {
                    subview.isHidden = true
                } else {
                    hide(in: subview)
                }
            }
        }
        hide(in: scrollView)
    }
}

/// The web view used on an iPad, which hides the shortcut bar only while a hardware keyboard is
/// connected, so the on-screen keyboard keeps its buttons.
private class PadWebView: WKWebView {
    private let emptyInputAssistantItem = EmptyInputAssistantItem()

    override var inputAssistantItem: UITextInputAssistantItem {
        GCKeyboard.coalesced == nil ? super.inputAssistantItem : emptyInputAssistantItem
    }
}

/// A shortcut bar item that never has any buttons.
private final class EmptyInputAssistantItem: UITextInputAssistantItem {
    override var leadingBarButtonGroups: [UIBarButtonItemGroup] {
        get { [] }
        set {}
    }

    override var trailingBarButtonGroups: [UIBarButtonItemGroup] {
        get { [] }
        set {}
    }
}
