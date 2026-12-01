package com.synapse.memors

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

// Reminders (when) and notifications (how they look and sound). The web app pushes its data here
// (cards, reminder prefs, translated labels) so the alarm still works when the app is closed and after a reboot.
object Notifier {
    private const val PREFS = "memors"
    private const val KEY = "data"
    private const val HW = "homework"
    private const val EX = "exam"
    private const val PR = "prepping"
    private const val GEN = "general"
    private val BASES = arrayOf(HW, EX, PR, GEN)

    fun save(c: Context, json: String) = c.getSharedPreferences(PREFS, 0).edit().putString(KEY, json).apply()

    private fun load(c: Context): JSONObject =
        try { JSONObject(c.getSharedPreferences(PREFS, 0).getString(KEY, "{}")!!) } catch (e: Exception) { JSONObject() }

    private fun prefs(o: JSONObject) = o.optJSONObject("prefs") ?: JSONObject()
    private fun labels(o: JSONObject) = o.optJSONObject("labels") ?: JSONObject()
    private fun id(base: String, rev: Int) = base + "_" + rev

    private fun sound(v: String?): Uri? = when {
        v.isNullOrEmpty() -> Settings.System.DEFAULT_NOTIFICATION_URI
        v == "silent" -> null
        else -> Uri.parse(v)
    }

    fun ensureChannels(c: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val o = load(c)
        val p = prefs(o)
        val l = labels(o)
        val rev = p.optInt("soundRev", 0)
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        // Android cannot change a channel sound later, so the revision is part of the id: drop old ones
        for (ch in nm.notificationChannels) {
            for (b in BASES) if (ch.id.startsWith(b + "_") && ch.id != id(b, rev)) nm.deleteNotificationChannel(ch.id)
        }
        val dl = sound(p.optString("soundDeadline"))
        make(nm, id(HW, rev), l.optString("chHomework", "Homework"), NotificationManager.IMPORTANCE_DEFAULT, dl)
        make(nm, id(EX, rev), l.optString("chExam", "Exam"), NotificationManager.IMPORTANCE_HIGH, dl)
        make(nm, id(PR, rev), l.optString("chPrep", "Prepping"), NotificationManager.IMPORTANCE_DEFAULT, dl)
        make(nm, id(GEN, rev), l.optString("notifs", "Notifications"), NotificationManager.IMPORTANCE_DEFAULT, sound(p.optString("soundGeneral")))
    }

    private fun make(nm: NotificationManager, id: String, name: String, imp: Int, snd: Uri?) {
        val ch = NotificationChannel(id, name, imp)
        if (snd == null) ch.setSound(null, null)
        else ch.setSound(snd, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
        nm.createNotificationChannel(ch)
    }

    // ---------- alarm ----------
    private fun alarmIntent(c: Context): PendingIntent =
        PendingIntent.getBroadcast(c, 1, Intent(c, ReminderReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun canExact(c: Context): Boolean =
        Build.VERSION.SDK_INT < 31 || (c.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()

    // one alarm per day at the reminder time; re-armed after every fire, after boot and after a settings change
    fun schedule(c: Context) {
        val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = alarmIntent(c)
        am.cancel(pi)
        val p = prefs(load(c))
        if (p.optString("freq", "due") == "off") return
        val t = p.optString("time", "08:00:00").split(":").map { it.toIntOrNull() ?: 0 }
        val cal = Calendar.getInstance()
        cal.set(Calendar.HOUR_OF_DAY, t.getOrElse(0) { 8 })
        cal.set(Calendar.MINUTE, t.getOrElse(1) { 0 })
        cal.set(Calendar.SECOND, t.getOrElse(2) { 0 })
        cal.set(Calendar.MILLISECOND, 0)
        if (cal.timeInMillis <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1)
        if (canExact(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
    }

    fun fire(c: Context) {
        val o = load(c)
        val p = prefs(o)
        val l = labels(o)
        val freq = p.optString("freq", "due")
        if (freq != "off") {
            val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            val cal = Calendar.getInstance()
            val today = f.format(cal.time)
            cal.add(Calendar.DAY_OF_YEAR, maxOf(1, p.optInt("daysBefore", 1)))
            val target = f.format(cal.time) // the due date that is "X days away" today
            val hw = StringBuilder(); val ex = StringBuilder(); val pr = StringBuilder()
            val cards = o.optJSONArray("cards")
            if (cards != null) for (i in 0 until cards.length()) {
                val k = cards.getJSONObject(i)
                if (k.optBoolean("done")) continue
                val due = k.optString("due")
                val d = if (due.length >= 10) due.substring(0, 10) else ""
                val hit = freq == "daily" || (freq == "due" && d == today) || (freq == "dx" && d == target)
                if (!hit) continue
                val sb = when (k.optString("type")) { "exam" -> ex; "prepping" -> pr; else -> hw }
                if (sb.isNotEmpty()) sb.append(", ")
                sb.append(k.optString("subject"))
            }
            val dl = p.optString("soundDeadline")
            if (hw.isNotEmpty()) show(c, 1, HW, l.optString("remTitle", "Homework"), hw.toString(), dl)
            if (ex.isNotEmpty()) show(c, 2, EX, l.optString("remExam", "Exam"), ex.toString(), dl)
            if (pr.isNotEmpty()) show(c, 3, PR, l.optString("remPrep", "Prepping"), pr.toString(), dl)
        }
        schedule(c)
    }

    fun test(c: Context, deadline: Boolean, l: JSONObject) {
        val p = prefs(load(c))
        show(c, if (deadline) 91 else 92, if (deadline) HW else GEN, l.optString("test", "Test"),
            l.optString(if (deadline) "soundDeadline" else "soundGeneral"), p.optString(if (deadline) "soundDeadline" else "soundGeneral"))
    }

    private fun show(c: Context, nid: Int, base: String, title: String, body: String, soundPref: String) {
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.areNotificationsEnabled()) return
        ensureChannels(c)
        val open = Intent(c, MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val rev = prefs(load(c)).optInt("soundRev", 0)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, id(base, rev)) else Notification.Builder(c)
        b.setSmallIcon(R.drawable.ic_notif).setContentTitle(title).setContentText(body)
            .setStyle(Notification.BigTextStyle().bigText(body)).setContentIntent(pi).setAutoCancel(true)
        if (Build.VERSION.SDK_INT < 26) b.setSound(sound(soundPref)) // older Android: the sound lives on the notification
        nm.notify(nid, b.build())
    }
}
