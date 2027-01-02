package com.wardellbagby.lyricistant.plugins

import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

@CapacitorPlugin(name = "Files")
@OptIn(ExperimentalUnsignedTypes::class)
class FilesPlugin : Plugin() {
  /**
   * Android can destroy the activity while the picker is showing, and saves the
   * pending call's data in a Bundle to replay it afterward. That's far too small
   * for a file, so the bytes to save wait on disk until [saveFile] needs them.
   */
  private val stagedSave: File
    get() = File(context.cacheDir, "pending-save.bin")

  @PluginMethod
  fun openFile(call: PluginCall) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
      putExtra(Intent.EXTRA_TITLE, "Lyrics.lyrics")
    }

    startActivityForResult(call, intent, "openFileResult")
  }

  /** Lets the user pick any number of files, resolving with `{ files: [...] }`. */
  @PluginMethod
  fun openFiles(call: PluginCall) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
    }

    startActivityForResult(call, intent, "openFilesResult")
  }

  /**
   * Sets the modified time of the lyrics file `id` to `lastModified` (in ms).
   * Capacitor's file plugin can't, and imported lyrics should keep the time
   * they were really last edited, not when they were imported.
   */
  @PluginMethod
  fun setModified(call: PluginCall) {
    val id = call.getString("id")
    val modified = call.getDouble("lastModified")
    if (id == null || modified == null || id.contains('/') || id.contains("..")) {
      call.reject("id and lastModified are required")
      return
    }
    // Capacitor's Directory.Data, and where MobileLyricsStorage keeps lyrics.
    val file = File(File(context.filesDir, "lyrics"), id)
    if (file.setLastModified(modified.toLong())) {
      call.resolve()
    } else {
      call.reject("Unable to set the modified time of $id")
    }
  }

  /** Holds the bytes that the next [saveFile] will write. */
  @PluginMethod
  fun stageSave(call: PluginCall) {
    val data = call.getArray("data")?.toList<Int>()
    if (data == null) {
      call.reject("data is required")
      return
    }
    runCatching {
      stagedSave.writeBytes(ByteArray(data.size) { data[it].toByte() })
    }
      .onSuccess { call.resolve() }
      .onFailure { call.reject(it.message) }
  }

  @PluginMethod
  fun saveFile(call: PluginCall) {
    val filePath = call.getString("path")
    if (!filePath.isNullOrBlank()) {
      val uri = Uri.parse(filePath)
      call.attemptFileSave(uri)
    } else {
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_TITLE, call.getString("defaultFileName"))
      }

      startActivityForResult(call, intent, "saveFileResult")
    }
  }

  @ActivityCallback
  private fun openFileResult(
    call: PluginCall?,
    result: ActivityResult
  ) {
    if (call == null) {
      return
    }
    val uri = result.data?.data
    if (uri == null) {
      call.resolve()
      return
    }

    runCatching {
      uri.persistIfPossible()
      val data = uri.read()
      call.resolve(PlatformFile(uri.toString(), uri.displayName, data))
    }.onFailure {
      call.reject(it.message ?: "Failed to open the file")
    }
  }

  @ActivityCallback
  private fun openFilesResult(
    call: PluginCall?,
    result: ActivityResult
  ) {
    if (call == null) {
      return
    }

    // One pick comes back as `data`, several as `clipData`.
    val data = result.data
    val clipData = data?.clipData
    val uris = if (clipData != null) {
      (0 until clipData.itemCount).map { clipData.getItemAt(it).uri }
    } else {
      listOfNotNull(data?.data)
    }

    // A file that can't be read is left out, so that the rest still import. The
    // contents are read right away, so there's no need to hold on to access to
    // them afterward (Android limits how many of those an app can have).
    val files = JSArray()
    var unreadable = 0
    uris.forEach { uri ->
      runCatching {
        files.put(PlatformFile(uri.toString(), uri.displayName, uri.read()).apply {
          // Kept so that imported lyrics don't look newly written.
          uri.lastModified?.let { put("lastModified", it) }
        })
      }.onFailure { unreadable++ }
    }
    call.resolve(JSObject().apply {
      put("files", files)
      put("unreadable", unreadable)
    })
  }

  @ActivityCallback
  private fun saveFileResult(
    call: PluginCall?,
    result: ActivityResult
  ) {
    if (call == null) {
      return
    }
    val uri = result.data?.data
    if (uri == null) {
      stagedSave.delete()
      call.resolve()
      return
    }

    call.attemptFileSave(uri)
  }

  private fun PluginCall.attemptFileSave(uri: Uri) {
    runCatching {
      uri.run {
        persistIfPossible()
        check(stagedSave.exists()) { "The lyrics to save are no longer available" }
        write(stagedSave.readBytes())
        displayName
      }
    }
      .onSuccess { name ->
        // A save that was replayed after the activity was recreated has nobody
        // waiting on what's in the editor, so the file's contents come along to
        // be opened in it.
        if (callbackId == PluginCall.CALLBACK_ID_DANGLING) {
          resolve(PlatformFile(uri.toString(), name, uri.read()))
        } else {
          resolve(FileMetadata(uri.toString(), name))
        }
      }
      .onFailure {
        reject(it.message ?: "Failed to save the file")
      }
    stagedSave.delete()
  }

  /** When the document was last modified, in ms, if its provider says. */
  private val Uri.lastModified: Long?
    get() = runCatching {
      context.contentResolver.query(
        this, arrayOf(DocumentsContract.Document.COLUMN_LAST_MODIFIED), null, null, null
      )?.use {
        val index = it.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED)
        if (!it.moveToFirst() || index < 0 || it.isNull(index)) {
          null
        } else {
          it.getLong(index).takeIf { modified -> modified > 0 }
        }
      }
    }.getOrNull()

  private val Uri.displayName: String?
    get() = context.contentResolver.query(
      this, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null
    )?.use {
      if (!it.moveToFirst()) {
        null
      } else {
        val displayNameIndex = it.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        it.getString(displayNameIndex)
      }
    }

  /** Not every provider offers persistable grants, but the file can still be used. */
  private fun Uri.persistIfPossible() {
    runCatching {
      context.contentResolver.takePersistableUriPermission(
        this, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION
      )
    }
  }

  /** Replaces the file's contents; plain "w" mode doesn't truncate for some providers. */
  private fun Uri.write(data: ByteArray) {
    val resolver = context.contentResolver
    try {
      (resolver.openOutputStream(this, "wt") ?: error("Failed to write to Uri: $this"))
        .use { it.write(data) }
    } catch (e: Exception) {
      val descriptor = resolver.openFileDescriptor(this, "rw") ?: throw e
      ParcelFileDescriptor.AutoCloseOutputStream(descriptor).use {
        it.channel.truncate(0)
        it.write(data)
      }
    }
  }

  private fun Uri.read(): UByteArray {
    return context.contentResolver.run {
      openInputStream(this@read)?.use {
        it.readBytes().asUByteArray()
      } ?: error("Failed to read from Uri: ${this@read}")
    }
  }

  @Suppress("FunctionName")
  private fun FileMetadata(
    path: String?,
    name: String?
  ) = JSObject().apply {
    put("path", path)
    put("name", name)
  }

  @Suppress("FunctionName")
  private fun PlatformFile(
    path: String?,
    name: String?,
    data: UByteArray
  ): JSObject {
    val dataArray = data.map { it.toShort() }.toShortArray()
    return FileMetadata(path, name).apply {
      put("data", JSObject.wrap(dataArray))
    }
  }
}