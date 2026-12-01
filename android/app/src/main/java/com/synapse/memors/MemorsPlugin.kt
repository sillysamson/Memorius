package com.synapse.memors

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.Settings
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File

// Everything the web app cannot do by itself: files, notifications + alarms, sounds, system bars.
@CapacitorPlugin(name = "Memors")
class MemorsPlugin : Plugin() {
    private var pendingBytes: ByteArray? = null

    override fun load() {
        val act = activity
        // edge to edge: the web page draws behind the system bars and gets their sizes as CSS variables
        WindowCompat.setDecorFitsSystemWindows(act.window, false)
        act.window.statusBarColor = Color.TRANSPARENT
        act.window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= 29) act.window.isNavigationBarContrastEnforced = false
        ViewCompat.setOnApplyWindowInsetsListener(act.window.decorView) { v, wi ->
            val bars = wi.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = wi.getInsets(WindowInsetsCompat.Type.ime())
            val d = act.resources.displayMetrics.density
            val o = JSObject()
            o.put("top", Math.round(bars.top / d)); o.put("bottom", Math.round(bars.bottom / d))
            o.put("left", Math.round(bars.left / d)); o.put("right", Math.round(bars.right / d))
            o.put("ime", Math.round(ime.bottom / d))
            notifyListeners("insets", o, true)
            ViewCompat.onApplyWindowInsets(v, wi)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(act.window.decorView)
    }

    // ---------- look ----------
    @PluginMethod
    fun setBars(call: PluginCall) {
        val dark = call.getBoolean("dark", true) == true
        activity.runOnUiThread {
            val c = WindowInsetsControllerCompat(activity.window, activity.window.decorView)
            c.isAppearanceLightStatusBars = !dark
            c.isAppearanceLightNavigationBars = !dark
            call.resolve()
        }
    }

    @PluginMethod
    fun setBattery(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        activity.runOnUiThread {
            val lp = activity.window.attributes
            lp.preferredRefreshRate = if (on) 30f else 0f // battery saver asks Android for 30 FPS
            activity.window.attributes = lp
            call.resolve()
        }
    }

    @PluginMethod
    fun openUrl(call: PluginCall) {
        try { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(call.getString("url")))) } catch (e: Exception) { /* no browser */ }
        call.resolve()
    }

    // ---------- reminders + notifications ----------
    @PluginMethod
    fun syncReminders(call: PluginCall) {
        Notifier.save(context, call.getString("data") ?: "{}")
        Notifier.ensureChannels(context)
        Notifier.schedule(context)
        call.resolve()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val o = JSObject()
        o.put("granted", NotificationManagerCompat.from(context).areNotificationsEnabled())
        o.put("exact", Notifier.canExact(context))
        call.resolve(o)
    }

    @PluginMethod
    fun requestNotifications(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 77)
        } else openNotifSettings(call)
        call.resolve()
    }

    @PluginMethod
    fun openNotifSettings(call: PluginCall) {
        val i = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        try { activity.startActivity(i) } catch (e: Exception) { /* ignore */ }
        call.resolve()
    }

    @PluginMethod
    fun requestExact(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= 31) {
            try { activity.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + context.packageName))) } catch (e: Exception) { /* ignore */ }
        }
        call.resolve()
    }

    @PluginMethod
    fun test(call: PluginCall) {
        val l = JSONObject((call.getObject("labels") ?: JSObject()).toString())
        Notifier.test(context, call.getBoolean("deadline", true) == true, l)
        call.resolve()
    }

    @PluginMethod
    fun pickSound(call: PluginCall) {
        val i = Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_NOTIFICATION)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, true)
        val cur = call.getString("current")
        if (!cur.isNullOrEmpty() && cur != "silent") i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(cur))
        startActivityForResult(call, i, "soundResult")
    }

    @ActivityCallback
    private fun soundResult(call: PluginCall?, r: ActivityResult) {
        if (call == null) return
        val o = JSObject()
        if (r.resultCode == Activity.RESULT_OK && r.data != null) {
            @Suppress("DEPRECATION")
            val u: Uri? = r.data!!.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
            when {
                u == null -> { o.put("uri", ""); o.put("silent", true); o.put("title", "") }
                u == Settings.System.DEFAULT_NOTIFICATION_URI -> { o.put("uri", ""); o.put("silent", false); o.put("title", "") }
                else -> {
                    o.put("uri", u.toString()); o.put("silent", false)
                    o.put("title", try { RingtoneManager.getRingtone(context, u).getTitle(context) } catch (e: Exception) { "" })
                }
            }
        }
        call.resolve(o)
    }

    // ---------- files ----------
    @PluginMethod
    fun pickFiles(call: PluginCall) {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            .addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivityForResult(call, i, "filesResult")
    }

    @ActivityCallback
    private fun filesResult(call: PluginCall?, r: ActivityResult) {
        if (call == null) return
        val arr = JSArray()
        if (r.resultCode == Activity.RESULT_OK && r.data != null) {
            val uris = ArrayList<Uri>()
            r.data!!.data?.let { uris.add(it) }
            r.data!!.clipData?.let { cd -> for (k in 0 until cd.itemCount) cd.getItemAt(k).uri?.let { uris.add(it) } }
            for (u in uris.distinct()) {
                try { context.contentResolver.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (e: Exception) { /* not persistable */ }
                val f = JSObject(); f.put("name", FileTools.queryName(context, u)); f.put("uri", u.toString()); arr.put(f)
            }
        }
        val o = JSObject(); o.put("files", arr); call.resolve(o)
    }

    @PluginMethod
    fun openFile(call: PluginCall) {
        try {
            val i = Intent(Intent.ACTION_VIEW).setData(Uri.parse(call.getString("uri"))).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            activity.startActivity(i)
        } catch (e: Exception) { /* nothing can open it, or the link is gone */ }
        call.resolve()
    }

    @PluginMethod
    fun importDoc(call: PluginCall) {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        startActivityForResult(call, i, "importResult")
    }

    @ActivityCallback
    private fun importResult(call: PluginCall?, r: ActivityResult) {
        if (call == null) return
        val u = r.data?.data
        if (r.resultCode != Activity.RESULT_OK || u == null) { call.resolve(JSObject()); return }
        Thread {
            val o = JSObject()
            try {
                val name = FileTools.queryName(context, u)
                val dot = name.lastIndexOf('.')
                val base = if (dot > 0) name.substring(0, dot) else name
                val ext = if (dot > 0) name.substring(dot + 1).lowercase() else "txt"
                o.put("title", base)
                when (ext) {
                    "pdf" -> { o.put("kind", "pdf"); o.put("ext", "pdf"); o.put("content", FileTools.copyToApp(context, u)) }
                    "docx" -> { o.put("kind", "text"); o.put("ext", "doc"); o.put("content", FileTools.docxText(context, u)) }
                    else -> {
                        var t = FileTools.readText(context, u)
                        if (t.indexOf('\u0000') >= 0) throw RuntimeException("binary")
                        if (ext == "doc" && t.lowercase().contains("<body")) t = FileTools.htmlToText(t)
                        o.put("kind", "text"); o.put("ext", if (ext == "doc") "doc" else "txt"); o.put("content", t)
                    }
                }
            } catch (e: Exception) { o.put("error", true) }
            call.resolve(o)
        }.start()
    }

    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            .addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        startActivityForResult(call, i, "folderResult")
    }

    @ActivityCallback
    private fun folderResult(call: PluginCall?, r: ActivityResult) {
        if (call == null) return
        val o = JSObject()
        val u = r.data?.data
        if (r.resultCode == Activity.RESULT_OK && u != null) {
            try { context.contentResolver.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION) } catch (e: Exception) { /* ignore */ }
            o.put("uri", u.toString())
            o.put("name", (DocumentsContract.getTreeDocumentId(u) ?: "").substringAfterLast(':').ifEmpty { "/" })
        }
        call.resolve(o)
    }

    // saves into the chosen storage folder, or asks where to save when none is chosen
    @PluginMethod
    fun exportFile(call: PluginCall) {
        val name = call.getString("name") ?: "file"
        val mime = call.getString("mime") ?: "application/octet-stream"
        val text = call.getString("text") ?: ""
        val bytes: ByteArray = try {
            when (call.getString("as")) {
                "doc" -> FileTools.docBytes(text)
                "pdf" -> FileTools.pdfBytes(text)
                "copy" -> FileTools.readFile(call.getString("path") ?: "")
                else -> text.toByteArray(Charsets.UTF_8)
            }
        } catch (e: Exception) { call.resolve(JSObject().put("ok", false)); return }

        val folder = call.getString("folderUri")
        if (!folder.isNullOrEmpty()) {
            try {
                val tree = Uri.parse(folder)
                val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
                val doc = DocumentsContract.createDocument(context.contentResolver, parent, mime, name)
                if (doc != null) {
                    context.contentResolver.openOutputStream(doc)!!.use { it.write(bytes) }
                    call.resolve(JSObject().put("ok", true)); return
                }
            } catch (e: Exception) { /* folder gone: ask instead */ }
        }
        pendingBytes = bytes
        val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name)
        startActivityForResult(call, i, "exportResult")
    }

    @ActivityCallback
    private fun exportResult(call: PluginCall?, r: ActivityResult) {
        if (call == null) return
        val u = r.data?.data
        var ok = false
        if (r.resultCode == Activity.RESULT_OK && u != null && pendingBytes != null) {
            try { context.contentResolver.openOutputStream(u)!!.use { it.write(pendingBytes!!) }; ok = true } catch (e: Exception) { /* failed */ }
        }
        pendingBytes = null
        call.resolve(JSObject().put("ok", ok))
    }

    // ---------- PDF pages ----------
    @PluginMethod
    fun pdfInfo(call: PluginCall) {
        var n = 0
        try {
            ParcelFileDescriptor.open(File(call.getString("path") ?: ""), ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                val rd = PdfRenderer(fd)
                try { n = rd.pageCount } finally { rd.close() }
            }
        } catch (e: Exception) { /* unreadable */ }
        call.resolve(JSObject().put("pages", n))
    }

    @PluginMethod
    fun pdfPage(call: PluginCall) {
        Thread {
            val o = JSObject()
            try {
                val w = call.getInt("width", 1000) ?: 1000
                ParcelFileDescriptor.open(File(call.getString("path") ?: ""), ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                    val rd = PdfRenderer(fd)
                    try {
                        val page = rd.openPage(call.getInt("index", 0) ?: 0)
                        try {
                            val h = Math.round(w.toFloat() * page.height / page.width)
                            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                            bmp.eraseColor(Color.WHITE)
                            page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            val bo = ByteArrayOutputStream()
                            bmp.compress(Bitmap.CompressFormat.JPEG, 85, bo)
                            bmp.recycle()
                            o.put("data", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP))
                        } finally { page.close() }
                    } finally { rd.close() }
                }
            } catch (e: Exception) { /* leave empty */ }
            call.resolve(o)
        }.start()
    }
}
