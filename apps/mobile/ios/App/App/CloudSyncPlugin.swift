import Capacitor
import CloudKit
import Foundation

/// Stores lyrics in the user's private CloudKit database so that they sync across
/// their devices. All of the "what should sync" logic lives in TypeScript
/// (LyricsSync); this is only a thin wrapper around CloudKit.
///
/// Each lyrics file is one record in a custom zone (custom zones are required for
/// fetching only what changed). The record name is the lyrics file's id, and the
/// `.lyrics` bytes are stored in an asset.
@objc(CloudSyncPlugin)
public class CloudSyncPlugin: CAPPlugin {
    private let container = CKContainer(identifier: "iCloud.com.wardellbagby.lyricistant")
    private var database: CKDatabase { container.privateCloudDatabase }
    private let zoneID = CKRecordZone.ID(zoneName: "Lyrics", ownerName: CKCurrentUserDefaultName)
    private let recordType = "Lyrics"

    /// Resolves `{available: Bool}`: whether the user is signed in to iCloud.
    @objc func isAvailable(_ call: CAPPluginCall) {
        Task {
            do {
                let status = try await container.accountStatus()
                call.resolve(["available": status == .available])
            } catch {
                call.resolve(["available": false])
            }
        }
    }

    /// Resolves `{changed: [{id, data, lastModified}], deleted: [id], token, reset}`.
    /// `data` is base64 and `lastModified` is in ms. `reset` is whether the zone
    /// had to be created again (e.g., the user reset their iCloud data), which
    /// means nothing that was uploaded before is there any more.
    @objc func fetchChanges(_ call: CAPPluginCall) {
        let token = decodeToken(call.getString("token"))
        Task {
            do {
                let zoneWasMissing = try await ensureZone()
                let result: ChangeSet
                do {
                    result = try await fetch(since: zoneWasMissing ? nil : token)
                } catch let error as CKError where error.code == .changeTokenExpired {
                    result = try await fetch(since: nil)
                }
                call.resolve([
                    "changed": result.changed,
                    "deleted": result.deleted,
                    "token": encodeToken(result.token) as Any,
                    "reset": zoneWasMissing,
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Creates or overwrites the given `lyrics: [{id, data, lastModified}]`.
    /// Resolves `{failed: [id]}`: the ones CloudKit didn't save.
    @objc func push(_ call: CAPPluginCall) {
        guard let lyrics = call.getArray("lyrics", JSObject.self) else {
            call.reject("lyrics is required")
            return
        }
        Task {
            var tempFiles: [URL] = []
            defer { tempFiles.forEach { try? FileManager.default.removeItem(at: $0) } }
            do {
                _ = try await ensureZone()
                var records: [CKRecord] = []
                for item in lyrics {
                    guard let id = item["id"] as? String,
                          let encoded = item["data"] as? String,
                          let data = Data(base64Encoded: encoded),
                          let modified = (item["lastModified"] as? NSNumber)?.doubleValue
                    else {
                        call.reject("Invalid lyrics")
                        return
                    }
                    let url = FileManager.default.temporaryDirectory
                        .appendingPathComponent(UUID().uuidString)
                    try data.write(to: url)
                    tempFiles.append(url)

                    let record = CKRecord(
                        recordType: recordType,
                        recordID: CKRecord.ID(recordName: id, zoneID: zoneID)
                    )
                    record["data"] = CKAsset(fileURL: url)
                    record["lastModified"] = Date(timeIntervalSince1970: modified / 1000)
                    records.append(record)
                }
                // .allKeys overwrites whatever is there; LyricsSync already decided
                // that this version should win.
                var failed: [String] = []
                for batch in records.chunked(into: CloudSyncPlugin.batchSize) {
                    let result = try await database.modifyRecords(
                        saving: batch,
                        deleting: [],
                        savePolicy: .allKeys
                    )
                    // The call only throws when the whole thing fails. One record
                    // not saving (e.g., out of space) is in its own result.
                    for (recordID, saved) in result.saveResults {
                        if case .failure = saved {
                            failed.append(recordID.recordName)
                        }
                    }
                }
                call.resolve(["failed": failed])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Deletes the lyrics with the given `ids`. Resolves `{failed: [id]}`: the ones
    /// CloudKit didn't delete.
    @objc func remove(_ call: CAPPluginCall) {
        guard let ids = call.getArray("ids", String.self) else {
            call.reject("ids is required")
            return
        }
        Task {
            do {
                _ = try await ensureZone()
                var failed: [String] = []
                for batch in ids.chunked(into: CloudSyncPlugin.batchSize) {
                    let result = try await database.modifyRecords(
                        saving: [],
                        deleting: batch.map { CKRecord.ID(recordName: $0, zoneID: zoneID) }
                    )
                    for (recordID, deleted) in result.deleteResults {
                        if case .failure = deleted {
                            failed.append(recordID.recordName)
                        }
                    }
                }
                call.resolve(["failed": failed])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Sets the modified time of the lyrics file `id` to `lastModified` (in ms).
    /// Capacitor's file plugin can't, and lyrics that are copied in from iCloud
    /// should keep the time they were really last edited, not when they arrived.
    @objc func setModified(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let modified = call.getDouble("lastModified"),
              !id.contains("/"), !id.contains("..")
        else {
            call.reject("id and lastModified are required")
            return
        }
        // Capacitor's Directory.Data, and where MobileLyricsStorage keeps lyrics.
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let file = documents.appendingPathComponent("lyrics").appendingPathComponent(id)
        do {
            try FileManager.default.setAttributes(
                [.modificationDate: Date(timeIntervalSince1970: modified / 1000)],
                ofItemAtPath: file.path
            )
            call.resolve()
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    /// CloudKit refuses to change more records than this in one call (the real
    /// limit is 400, but it also limits how much is in a call).
    private static let batchSize = 100

    private struct ChangeSet {
        var changed: [JSObject] = []
        var deleted: [String] = []
        var token: CKServerChangeToken?
    }

    private func fetch(since start: CKServerChangeToken?) async throws -> ChangeSet {
        var set = ChangeSet()
        var token = start
        var moreComing = true
        while moreComing {
            let page = try await database.recordZoneChanges(inZoneWith: zoneID, since: token)
            for (recordID, result) in page.modificationResultsByID {
                guard let record = try? result.get().record else {
                    NSLog("CloudSync: skipping %@, which couldn't be fetched", recordID.recordName)
                    continue
                }
                guard let asset = record["data"] as? CKAsset,
                      let url = asset.fileURL,
                      let modified = record["lastModified"] as? Date
                else { continue }
                set.changed.append([
                    "id": record.recordID.recordName,
                    "data": try Data(contentsOf: url).base64EncodedString(),
                    "lastModified": Int(modified.timeIntervalSince1970 * 1000),
                ])
            }
            set.deleted.append(contentsOf: page.deletions.map { $0.recordID.recordName })
            token = page.changeToken
            moreComing = page.moreComing
        }
        set.token = token
        return set
    }

    /// Makes sure the zone exists.
    /// - Returns: Whether it had to be created.
    private func ensureZone() async throws -> Bool {
        let existing = try await database.recordZones(for: [zoneID])
        if let result = existing[zoneID], case .success = result {
            return false
        }
        _ = try await database.modifyRecordZones(saving: [CKRecordZone(zoneID: zoneID)], deleting: [])
        return true
    }

    private func encodeToken(_ token: CKServerChangeToken?) -> String? {
        guard let token = token,
              let data = try? NSKeyedArchiver.archivedData(
                  withRootObject: token,
                  requiringSecureCoding: true
              )
        else { return nil }
        return data.base64EncodedString()
    }

    private func decodeToken(_ encoded: String?) -> CKServerChangeToken? {
        guard let encoded = encoded,
              let data = Data(base64Encoded: encoded)
        else { return nil }
        return try? NSKeyedUnarchiver.unarchivedObject(ofClass: CKServerChangeToken.self, from: data)
    }
}

private extension Array {
    func chunked(into size: Int) -> [[Element]] {
        stride(from: 0, to: count, by: size).map { Array(self[$0 ..< Swift.min($0 + size, count)]) }
    }
}
