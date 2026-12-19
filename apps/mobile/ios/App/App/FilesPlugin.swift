import Capacitor
import UIKit
import MobileCoreServices
import UniformTypeIdentifiers
import Foundation
import JavaScriptCore

@objc(FilesPlugin)
public class FilesPlugin: CAPPlugin, UIDocumentPickerDelegate, UINavigationControllerDelegate {
    private var delegate: UIDocumentPickerDelegate? = nil

    @objc func openFile(_ call: CAPPluginCall) {
        guard let viewController = self.bridge?.viewController else {
            return
        }
        let types = [UTType.data]

        DispatchQueue.main.async {
            let documentPickerController = UIDocumentPickerViewController(
                forOpeningContentTypes: types
            )

            self.delegate = OpenFileDelegate(call);
            documentPickerController.delegate = self.delegate;

            viewController.present(documentPickerController, animated: true, completion: nil)
        }
    }

    /// Lets the user pick any number of files, resolving with `{ files: [...] }`.
    @objc func openFiles(_ call: CAPPluginCall) {
        guard let viewController = self.bridge?.viewController else {
            return
        }

        DispatchQueue.main.async {
            let documentPickerController = UIDocumentPickerViewController(
                forOpeningContentTypes: [UTType.data]
            )
            documentPickerController.allowsMultipleSelection = true

            self.delegate = OpenFilesDelegate(call)
            documentPickerController.delegate = self.delegate

            viewController.present(documentPickerController, animated: true, completion: nil)
        }
    }

    /// Lets the user pick an MP3 or WAV file, resolving with its name, mime type and
    /// base64 data, or with nothing if they cancel.
    @objc func openAudioFile(_ call: CAPPluginCall) {
        guard let viewController = self.bridge?.viewController else {
            return
        }

        DispatchQueue.main.async {
            let documentPickerController = UIDocumentPickerViewController(
                forOpeningContentTypes: [UTType.mp3, UTType.wav]
            )

            self.delegate = OpenAudioFileDelegate(call)
            documentPickerController.delegate = self.delegate

            viewController.present(documentPickerController, animated: true, completion: nil)
        }
    }

    @objc func saveFile(_ call: CAPPluginCall) {
        guard let encodedData = call.getString("data"),
              let data = Data(base64Encoded: encodedData)
        else {
            call.reject("Couldn't decode the data to save")
            return
        }
        guard let url = getPathFromCall(call) else {
            showSaveFilePicker(call, data);
            return;
        }

        let error: NSErrorPointer = nil
        let coordinator = NSFileCoordinator(filePresenter: nil)
        coordinator.coordinate(writingItemAt: url, error: error) { urlToWrite in
            do {
                try data.write(to: urlToWrite)
                call.resolve(FileMetadata(url))
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    private func getPathFromCall(_ call: CAPPluginCall) -> URL? {
        guard let encodedBookmarkData = call.getString("path") else {
            return nil
        }
        guard let bookmarkData = Data(base64Encoded: encodedBookmarkData) else {
            return nil
        }
        do {
            var bookmarkDataIsStale = false
            let url = try URL(resolvingBookmarkData: bookmarkData, bookmarkDataIsStale: &bookmarkDataIsStale)
            if bookmarkDataIsStale {
                return nil
            }
            return url
        } catch {
            return nil
        }
    }

    private func showSaveFilePicker(_ call: CAPPluginCall, _ data: Data) {
        guard let viewController = self.bridge?.viewController else {
            return
        }
        let fileManager = FileManager.default

        let fileName = call.getString("defaultFileName")!

        DispatchQueue.main.async {
            let documentPickerController = UIDocumentPickerViewController(
                forOpeningContentTypes: [.folder])

            self.delegate = SaveFileDelegate(call, fileName, data);
            documentPickerController.delegate = self.delegate;

            viewController.present(documentPickerController, animated: true, completion: nil)
        }
    }
}

private func FileMetadata(_ path: URL) -> [String: Any] {
    let metadata = ["name": path.lastPathComponent]
    do {
        return metadata
            .merging([
                         "path": try path.bookmarkData(
                                 options: .minimalBookmark,
                                 includingResourceValuesForKeys: nil,
                                 relativeTo: nil
                             )
                             .base64EncodedString()
                     ]
            ) { (current, _) in
                current
            }
    } catch {
        return metadata
    }
}

private func PlatformFile(_ path: URL, _ data: Data) -> [String: Any] {
    FileMetadata(path).merging(["data": data.base64EncodedString()]) { (current, _) in
        current
    }
}

private class OpenFileDelegate: NSObject, UIDocumentPickerDelegate {
    private let call: CAPPluginCall;

    init(_ call: CAPPluginCall) {
        self.call = call;
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let filePath = urls.first else {
            return
        }
        if (filePath.startAccessingSecurityScopedResource()) {
            let error: NSErrorPointer = nil
            let coordinator = NSFileCoordinator(filePresenter: nil)
            coordinator.coordinate(readingItemAt: filePath, error: error) { url in
                do {
                    let data = try Data(contentsOf: url)
                    call.resolve(PlatformFile(filePath, data));
                } catch {
                    call.reject("Unable to read the selected file", nil, error);
                }
            }
            if (error != nil) {
                call.reject("Unable to read the selected file", nil, error?.pointee)
            }
        } else {
            call.reject("Unable to read the selected file")
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        self.call.resolve();
    }
}

private class OpenFilesDelegate: NSObject, UIDocumentPickerDelegate {
    private let call: CAPPluginCall

    init(_ call: CAPPluginCall) {
        self.call = call
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        var files: [[String: Any]] = []
        var unreadable = 0
        // A file that can't be read is left out, so that the rest still import.
        for url in urls {
            guard url.startAccessingSecurityScopedResource() else {
                unreadable += 1
                continue
            }
            defer { url.stopAccessingSecurityScopedResource() }

            var wasRead = false
            let error: NSErrorPointer = nil
            let coordinator = NSFileCoordinator(filePresenter: nil)
            coordinator.coordinate(readingItemAt: url, error: error) { readableUrl in
                if let data = try? Data(contentsOf: readableUrl) {
                    var file = PlatformFile(url, data)
                    // Kept so that imported lyrics don't look newly written.
                    if let modified = try? readableUrl
                        .resourceValues(forKeys: [.contentModificationDateKey])
                        .contentModificationDate {
                        file["lastModified"] = Int(modified.timeIntervalSince1970 * 1000)
                    }
                    files.append(file)
                    wasRead = true
                }
            }
            if !wasRead {
                unreadable += 1
            }
        }
        call.resolve(["files": files, "unreadable": unreadable])
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        self.call.resolve(["files": [], "unreadable": 0])
    }
}

private class OpenAudioFileDelegate: NSObject, UIDocumentPickerDelegate {
    private let call: CAPPluginCall

    init(_ call: CAPPluginCall) {
        self.call = call
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else {
            call.resolve()
            return
        }
        // The audio is copied into the lyrics, so access is only needed while reading it.
        let isAccessing = url.startAccessingSecurityScopedResource()
        defer {
            if isAccessing {
                url.stopAccessingSecurityScopedResource()
            }
        }

        var readError: Error? = nil
        var data: Data? = nil
        let error: NSErrorPointer = nil
        NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, error: error) { readableUrl in
            do {
                data = try Data(contentsOf: readableUrl)
            } catch {
                readError = error
            }
        }
        guard let data = data else {
            call.reject("Unable to read the selected audio", nil, readError ?? error?.pointee)
            return
        }
        var result: [String: Any] = [
            "name": url.lastPathComponent,
            "data": data.base64EncodedString(),
        ]
        if let mimeType = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType {
            result["mimeType"] = mimeType
        }
        call.resolve(result)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        self.call.resolve()
    }
}

private class SaveFileDelegate: NSObject, UIDocumentPickerDelegate {
    private let call: CAPPluginCall;
    private let fileName: String;
    private let data: Data;

    init(_ call: CAPPluginCall, _ fileName: String, _ data: Data) {
        self.call = call;
        self.fileName = fileName;
        self.data = data;
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let chosenDirectory = urls.first else {
            return
        }

        if (!chosenDirectory.startAccessingSecurityScopedResource() || !chosenDirectory.hasDirectoryPath) {
            return call.reject("Unable to save the file - bad directory");
        }
        let userSelectedFilePath = URL(string: self.fileName, relativeTo: chosenDirectory)!

        let filePath: URL
        if (FileManager.default.fileExists(atPath: userSelectedFilePath.path)) {
            let fileName1 = userSelectedFilePath.lastPathComponent
            let newFileName = "\(self.getCurrentShortDateTime())-\(fileName1)"

            filePath = userSelectedFilePath.deletingLastPathComponent().appendingPathComponent(newFileName)
        } else {
            filePath = userSelectedFilePath
        }

        if (!FileManager.default.createFile(atPath: filePath.path, contents: self.data)) {
            self.call.reject("Unable to save the file - bad file " + filePath.absoluteString)
            return
        }

        call.resolve(FileMetadata(filePath))
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        self.call.resolve();
    }

    private func getCurrentShortDateTime() -> String {
        return Date().ISO8601Format()
    }
}

extension UTType {
    static let LyricsFileFormat = UTType(exportedAs: "com.wardellbagby.lyrics")
}
