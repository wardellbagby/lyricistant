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

    /// Resolves `{changed: [{id, data, lastModified}], deleted: [id], token}`.
    /// `data` is base64 and `lastModified` is in ms.
    @objc func fetchChanges(_ call: CAPPluginCall) {
        let token = decodeToken(call.getString("token"))
        Task {
            do {
                try await ensureZone()
                let result: ChangeSet
                do {
                    result = try await fetch(since: token)
                } catch let error as CKError where error.code == .changeTokenExpired {
                    result = try await fetch(since: nil)
                }
                call.resolve([
                    "changed": result.changed,
                    "deleted": result.deleted,
                    "token": encodeToken(result.token) as Any,
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Creates or overwrites the given `lyrics: [{id, data, lastModified}]`.
    @objc func push(_ call: CAPPluginCall) {
        guard let lyrics = call.getArray("lyrics", JSObject.self) else {
            call.reject("lyrics is required")
            return
        }
        Task {
            var tempFiles: [URL] = []
            defer { tempFiles.forEach { try? FileManager.default.removeItem(at: $0) } }
            do {
                try await ensureZone()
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
                _ = try await database.modifyRecords(
                    saving: records,
                    deleting: [],
                    savePolicy: .allKeys
                )
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// Deletes the lyrics with the given `ids`.
    @objc func remove(_ call: CAPPluginCall) {
        guard let ids = call.getArray("ids", String.self) else {
            call.reject("ids is required")
            return
        }
        Task {
            do {
                try await ensureZone()
                _ = try await database.modifyRecords(
                    saving: [],
                    deleting: ids.map { CKRecord.ID(recordName: $0, zoneID: zoneID) }
                )
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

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
            for (_, result) in page.modificationResultsByID {
                let record = try result.get().record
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

    private func ensureZone() async throws {
        _ = try await database.modifyRecordZones(saving: [CKRecordZone(zoneID: zoneID)], deleting: [])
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
