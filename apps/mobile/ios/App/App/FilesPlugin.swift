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

    @objc func saveFile(_ call: CAPPluginCall) {
        guard let dataBytes = call.getArray("data")?.map({ value in
            (value as! NSNumber).uint8Value
        })
        else {
            call.reject("Couldn't convert data to UTF")
            return
        }
        let data = Data(bytes: dataBytes, count: dataBytes.count)
        guard let url = getPathFromCall(call) else {
            showSaveFilePicker(call, data);
            return;
        }

        var coordError: NSError?
        let coordinator = NSFileCoordinator(filePresenter: nil)
        coordinator.coordinate(writingItemAt: url, error: &coordError) { urlToWrite in
            do {
                try data.write(to: urlToWrite, options: .atomic)
                call.resolve(FileMetadata(url))
            } catch {
                call.reject(error.localizedDescription)
            }
        }
        if let coordError {
            call.reject(coordError.localizedDescription, nil, coordError)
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

private func PlatformFile(_ path: URL, _ data: [UInt8]) -> [String: Any] {
    FileMetadata(path).merging(["data": data]) { (current, _) in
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
            var coordError: NSError?
            let coordinator = NSFileCoordinator(filePresenter: nil)
            coordinator.coordinate(readingItemAt: filePath, error: &coordError) { url in
                do {
                    let data = [UInt8](try Data(contentsOf: url))
                    call.resolve(PlatformFile(filePath, data));
                } catch {
                    call.reject("Unable to read the selected file", nil, error);
                }
            }
            if let coordError {
                call.reject("Unable to read the selected file", nil, coordError)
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
            var coordError: NSError?
            let coordinator = NSFileCoordinator(filePresenter: nil)
            coordinator.coordinate(readingItemAt: url, error: &coordError) { readableUrl in
                if let data = try? Data(contentsOf: readableUrl) {
                    var file = PlatformFile(url, [UInt8](data))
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
