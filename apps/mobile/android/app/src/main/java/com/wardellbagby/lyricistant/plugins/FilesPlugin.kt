package com.wardellbagby.lyricistant.plugins

import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.util.Base64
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
   * Lets the user pick an MP3 or WAV file, resolving with its name, mime type and
   * base64 data, or with nothing if they cancel.
   */
  @PluginMethod
  fun openAudioFile(call: PluginCall) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
      putExtra(
        Intent.EXTRA_MIME_TYPES,
        arrayOf("audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave")
      )
    }

    startActivityForResult(call, intent, "openAudioFileResult")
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
      uri.persist()
      val data = uri.read()
      call.resolve(PlatformFile(uri.toString(), uri.displayName, data))
    }
  }

  @ActivityCallback
  private fun openAudioFileResult(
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

    // The audio is copied into the lyrics, so there's no need to keep access to it.
    runCatching {
      JSObject().apply {
        put("name", uri.displayName)
        put("mimeType", context.contentResolver.getType(uri))
        put("data", uri.read().toBase64())
      }
    }
      .onSuccess { call.resolve(it) }
      .onFailure { call.reject("Unable to read the selected audio", it as? Exception) }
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
      call.resolve()
      return
    }

    call.attemptFileSave(uri)
  }

  private fun PluginCall.attemptFileSave(uri: Uri) {
    runCatching {
      uri.run {
        persist()
        val data = getString("data")
          ?.let { Base64.decode(it, Base64.DEFAULT).asUByteArray() }
          ?: kotlin.error("Received no data to write?")

        write(data)
        displayName
      }
    }
      .onSuccess { name ->
        resolve(FileMetadata(uri.toString(), name))
      }
      .onFailure {
        reject(it.message)
      }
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

  private fun Uri.persist() {
    context.contentResolver.run {
      takePersistableUriPermission(
        this@persist, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION
      )
    }
  }

  private fun Uri.write(data: UByteArray) {
    context.contentResolver.run {
      openOutputStream(this@write)?.use {
        it.write(data.asByteArray())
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
  ): JSObject = FileMetadata(path, name).apply {
    put("data", data.toBase64())
  }

  private fun UByteArray.toBase64(): String =
    Base64.encodeToString(asByteArray(), Base64.NO_WRAP)
}