package com.synapse.memors

import android.content.Context
import android.graphics.Canvas
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.provider.OpenableColumns
import android.text.Html
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipInputStream

object FileTools {
    fun newId(): String = java.lang.Long.toString(System.currentTimeMillis(), 36) + Integer.toString((Math.random() * 1679616).toInt(), 36)

    fun queryName(c: Context, u: Uri): String {
        try {
            c.contentResolver.query(u, null, null, null, null)?.use { cur ->
                if (cur.moveToFirst()) {
                    val i = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (i >= 0) cur.getString(i)?.let { return it }
                }
            }
        } catch (e: Exception) { /* fall through */ }
        return u.lastPathSegment ?: "file"
    }

    private fun readAll(input: InputStream): ByteArray {
        val bo = ByteArrayOutputStream()
        input.use { it.copyTo(bo) }
        return bo.toByteArray()
    }

    fun readText(c: Context, u: Uri): String = String(readAll(c.contentResolver.openInputStream(u)!!), Charsets.UTF_8)

    fun readFile(path: String): ByteArray = readAll(File(path).inputStream())

    // text of a .docx (word/document.xml, tags stripped)
    fun docxText(c: Context, u: Uri): String {
        ZipInputStream(c.contentResolver.openInputStream(u)).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                if (e.name == "word/document.xml") {
                    var xml = String(z.readBytes(), Charsets.UTF_8)
                    xml = xml.replace("</w:p>", "\n").replace(Regex("<w:br[^>]*/>"), "\n").replace(Regex("<w:tab[^>]*/>"), "\t")
                    xml = xml.replace(Regex("<[^>]+>"), "")
                    return xml.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").trim()
                }
            }
        }
        throw IOException("no document.xml")
    }

    fun htmlToText(html: String): String = Html.fromHtml(html, Html.FROM_HTML_MODE_LEGACY).toString().trim()

    fun copyToApp(c: Context, u: Uri): String {
        val dir = File(c.filesDir, "pdf").also { it.mkdirs() }
        val out = File(dir, newId() + ".pdf")
        out.writeBytes(readAll(c.contentResolver.openInputStream(u)!!))
        return out.absolutePath
    }

    fun docBytes(text: String): ByteArray {
        val html = "<html><head><meta charset=\"utf-8\"></head><body>" +
            text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>") + "</body></html>"
        return html.toByteArray(Charsets.UTF_8)
    }

    // simple text PDF, A4, wraps and paginates
    fun pdfBytes(text: String): ByteArray {
        val pw = 595; val ph = 842; val margin = 40
        val doc = PdfDocument()
        val tp = TextPaint().apply { isAntiAlias = true; textSize = 12f }
        val width = pw - 2 * margin
        val avail = ph - 2 * margin
        val layout = StaticLayout.Builder.obtain(text, 0, text.length, tp, width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(2f, 1f).build()
        val lines = layout.lineCount
        var start = 0; var pageNo = 1
        do {
            var end = start
            while (end < lines && layout.getLineBottom(end) - layout.getLineTop(start) <= avail) end++
            if (end == start) end = start + 1
            val page = doc.startPage(PdfDocument.PageInfo.Builder(pw, ph, pageNo).create())
            val cv: Canvas = page.canvas
            cv.save()
            cv.translate(margin.toFloat(), (margin - layout.getLineTop(start)).toFloat())
            cv.clipRect(0, layout.getLineTop(start), width, layout.getLineBottom(end - 1))
            layout.draw(cv)
            cv.restore()
            doc.finishPage(page)
            start = end; pageNo++
        } while (start < lines)
        val bo = ByteArrayOutputStream()
        doc.writeTo(bo)
        doc.close()
        return bo.toByteArray()
    }
}
