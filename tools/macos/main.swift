import AppKit
@preconcurrency import WebKit

private let hosted = "https://berrry.wine"

private struct LaunchOptions {
    var origin = URL(string: hosted)!
    var smoke = false
    var smokeApp: String?

    init?(_ arguments: [String]) {
        for arg in arguments where !arg.hasPrefix("-psn_") {
            if arg == "--smoke-test" {
                smoke = true
            } else if arg.hasPrefix("--smoke-app=") {
                let key = String(arg.dropFirst("--smoke-app=".count))
                guard key.range(of: #"^[a-z0-9_-]+$"#, options: .regularExpression) != nil else { return nil }
                smokeApp = key
            } else if arg.hasPrefix("--local-url="),
                      let url = URL(string: String(arg.dropFirst("--local-url=".count))),
                      url.scheme == "http", url.host == "127.0.0.1", url.port != nil,
                      url.user == nil, url.password == nil,
                      url.query == nil, url.fragment == nil,
                      url.path.isEmpty || url.path == "/" {
                origin = url
            } else {
                return nil
            }
        }
        if smokeApp != nil && !smoke { return nil }
    }
}

private final class Desktop: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let options: LaunchOptions
    var window: NSWindow!
    var web: WKWebView!
    var smokeProbeRunning = false

    init(_ options: LaunchOptions) {
        self.options = options
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        if options.smoke {
            config.websiteDataStore = .nonPersistent()
        }
        config.preferences.isElementFullscreenEnabled = true
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 760),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Berrry Wine"
        window.minSize = NSSize(width: 640, height: 480)
        window.contentView = web
        window.isReleasedWhenClosed = false
        window.center()
        if options.smoke {
            DispatchQueue.main.asyncAfter(deadline: .now() + 35) {
                fputs("Timed out waiting for the Berrry Wine desktop\n", stderr)
                exit(1)
            }
        } else {
            window.setFrameAutosaveName("BerrryWineWindow")
            installMenu()
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }
        home()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows { window?.makeKeyAndOrderFront(nil) }
        return true
    }

    @objc func home() {
        web.load(URLRequest(url: options.origin))
    }

    @objc func heroes() {
        var url = URLComponents(url: options.origin, resolvingAgainstBaseURL: false)!
        url.queryItems = [URLQueryItem(name: "app", value: "heroes3_demo")]
        web.load(URLRequest(url: url.url!))
    }

    @objc func reload() { web.reload() }

    @objc func back() {
        if web.canGoBack { web.goBack() }
    }

    @objc func fullScreen() { window.toggleFullScreen(nil) }

    private func installMenu() {
        let main = NSMenu()
        func submenu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            item.submenu = NSMenu(title: title)
            main.addItem(item)
            return item.submenu!
        }
        func add(_ menu: NSMenu, _ title: String, _ action: Selector, _ key: String, target: AnyObject? = nil) {
            let item = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
            item.target = target
        }
        let app = submenu("Berrry Wine")
        add(app, "About Berrry Wine", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "")
        app.addItem(.separator())
        add(app, "Hide Berrry Wine", #selector(NSApplication.hide(_:)), "h")
        add(app, "Quit Berrry Wine", #selector(NSApplication.terminate(_:)), "q")

        let edit = submenu("Edit")
        for (title, selector, key) in [
            ("Undo", "undo:", "z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"),
            ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a"),
        ] {
            add(edit, title, NSSelectorFromString(selector), key)
        }

        let play = submenu("Play")
        add(play, "Desktop", #selector(home), "1", target: self)
        add(play, "Heroes III Demo", #selector(heroes), "2", target: self)
        play.addItem(.separator())
        add(play, "Back", #selector(back), "[", target: self)
        add(play, "Reload", #selector(reload), "r", target: self)
        let view = submenu("View")
        add(view, "Toggle Full Screen", #selector(fullScreen), "f", target: self)
        view.items.last?.keyEquivalentModifierMask = [.command, .control]
        NSApp.mainMenu = main
    }

    private func comesFromDesktop(_ url: URL) -> Bool {
        url.scheme == options.origin.scheme && url.host == options.origin.host &&
            url.port == options.origin.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && (comesFromDesktop(url) || url.scheme == "blob") {
            decisionHandler(.download)
        } else if action.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
        } else if comesFromDesktop(url) {
            decisionHandler(action.targetFrame == nil ? .cancel : .allow)
            if action.targetFrame == nil { webView.load(action.request) }
        } else {
            decisionHandler(.cancel)
            if !options.smoke && action.navigationType == .linkActivated &&
                (url.scheme == "https" || url.scheme == "http") {
                NSWorkspace.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.url : nil)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if (error as NSError).code != NSURLErrorCancelled { showError(error) }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showError(error) }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showError(error)
    }

    private func showError(_ error: Error) {
        if options.smoke {
            fputs("\(error.localizedDescription)\n", stderr)
            exit(1)
        }
        NSAlert(error: error).beginSheetModal(for: window)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard options.smoke, !smokeProbeRunning else { return }
        smokeProbeRunning = true
        webView.callAsyncJavaScript("""
        let emulatorModule = false, emulatorError = null;
        try {
          emulatorModule = (await WineAssembly.getWasmModule()) instanceof WebAssembly.Module;
        } catch (error) {
          emulatorError = String(error);
        }
        let guestWindow = null, guestSteps = null;
        if (emulatorModule && guestApp) {
          // A hidden view pauses live guest scheduling. Frozen steps exercise
          // the same runtime while keeping the test out of the active desktop.
          window.WineFrozen.setEnabled(true);
          await window.wineShell.launchApp(guestApp);
          guestSteps = (await window.WineFrozen.step(24)).ran;
          const windows = Object.values(window.sharedRenderer?.windows ?? {});
          guestWindow = windows.find(win => win.visible && !win.isChild && win.title)?.title ?? null;
        }
        return JSON.stringify({title: document.title, origin: location.origin,
          desktop: !!document.getElementById('desktop-icons') && !!window.wineShell,
          secure: isSecureContext, isolated: globalThis.crossOriginIsolated === true,
          sharedArrayBuffer: typeof SharedArrayBuffer === 'function',
          wasmTailCalls: typeof WineAssembly !== 'undefined' && WineAssembly.supportsWasmTailCalls(),
          emulatorModule, emulatorError, guestApp, guestWindow, guestSteps,
          guestLog: guestApp && !guestWindow ? document.getElementById('log')?.textContent?.slice(-2000) : null});
        """, arguments: ["guestApp": options.smokeApp as Any? ?? NSNull()], in: nil, in: .page) { outcome in
            if case .failure(let error) = outcome {
                fputs("\(error as NSError)\n", stderr)
                exit(1)
            }
            guard case .success(let result) = outcome, let json = result as? String,
                  let data = json.data(using: .utf8),
                  let report = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { exit(1) }
            print(json)
            let ready = (report["title"] as? String)?.contains("Berrry Wine") == true &&
                report["secure"] as? Bool == true && report["emulatorModule"] as? Bool == true &&
                report["desktop"] as? Bool == true &&
                (self.options.smokeApp == nil || report["guestWindow"] is String)
            exit(ready ? 0 : 1)
        }
    }
}

guard let options = LaunchOptions(Array(CommandLine.arguments.dropFirst())) else {
    fputs("Usage: BerrryWine [--local-url=http://127.0.0.1:PORT] [--smoke-test [--smoke-app=ID]]\n", stderr)
    exit(2)
}
let app = NSApplication.shared
private let desktop = Desktop(options)
app.setActivationPolicy(options.smoke ? .prohibited : .regular)
app.delegate = desktop
app.run()
