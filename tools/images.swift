// Renders the app icon and the iPhone start images with Safari's engine, on a Mac.
// Run only after changing assets/app-icon.svg, tools/splash.html or the doors: swift tools/images.swift
import AppKit
import WebKit

struct Shot {
    let source: String
    let width: CGFloat
    let height: CGFloat
    let scale: CGFloat
    let target: String
}

let shots = [180, 192, 512].map { size in
    Shot(source: "assets/app-icon.svg", width: 1024, height: 1024, scale: CGFloat(size) / 1024, target: "docs/icons/icon-\(size).png")
} + [
    Shot(source: "tools/splash.html", width: 393, height: 852, scale: 3, target: "docs/icons/splash-15-pro.png"),
    Shot(source: "tools/splash.html", width: 430, height: 932, scale: 3, target: "docs/icons/splash-15-pro-max.png"),
]
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

@MainActor
final class Renderer: NSObject, WKNavigationDelegate {
    private var loaded: CheckedContinuation<Void, Never>?

    func render(_ shot: Shot) async throws {
        let (pixelsWide, pixelsHigh) = (shot.width * shot.scale, shot.height * shot.scale)
        let density = NSScreen.main?.backingScaleFactor ?? 1
        let frame = CGRect(x: 0, y: 0, width: pixelsWide / density, height: pixelsHigh / density)
        let view = WKWebView(frame: frame)
        view.navigationDelegate = self
        let source = root.appendingPathComponent(shot.source)
        // An SVG is shown through a page, so it always fills the frame.
        let body = shot.source.hasSuffix(".svg")
            ? "<style>body{margin:0}img{display:block;width:100vw;height:100vh}</style><img src=\"\(source.absoluteString)\">"
            : try String(contentsOf: source, encoding: .utf8)
        let page = source.deletingLastPathComponent().appendingPathComponent(".render.html")
        try body.write(to: page, atomically: true, encoding: .utf8)
        defer { try? FileManager.default.removeItem(at: page) }
        if !shot.source.hasSuffix(".svg") { view.pageZoom = shot.scale / density }
        await withCheckedContinuation { continuation in
            loaded = continuation
            view.loadFileURL(page, allowingReadAccessTo: root)
        }
        _ = try await view.callAsyncJavaScript("await document.fonts.ready", contentWorld: .page)
        let configuration = WKSnapshotConfiguration()
        configuration.afterScreenUpdates = true
        let image = try await view.takeSnapshot(configuration: configuration)
        try save(image, width: Int(pixelsWide.rounded()), height: Int(pixelsHigh.rounded()), to: shot.target)
    }

    /// Draws into an opaque bitmap of the exact size: iPhone icons must not be transparent.
    private func save(_ image: NSImage, width: Int, height: Int, to path: String) throws {
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                      space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue),
              let picture = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
        else { fail("Could not draw \(path)") }
        context.interpolationQuality = .high
        context.draw(picture, in: CGRect(x: 0, y: 0, width: width, height: height))
        guard let result = context.makeImage(),
              let data = NSBitmapImageRep(cgImage: result).representation(using: .png, properties: [:])
        else { fail("Could not save \(path)") }
        try data.write(to: root.appendingPathComponent(path))
        print(path, width, height, data.count / 1024, "KB")
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded?.resume()
        loaded = nil
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { fail("Rendering took too long") }
Task { @MainActor in
    do {
        try FileManager.default.createDirectory(at: root.appendingPathComponent("docs/icons"), withIntermediateDirectories: true)
        let renderer = Renderer()
        for shot in shots { try await renderer.render(shot) }
        exit(0)
    } catch {
        fail("\(error)")
    }
}
app.run()
