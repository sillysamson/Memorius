package com.synapse.memors

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.HapticFeedbackConstants
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

// Haptics (asset pack, ported to Kotlin): medium uses the system effect, light/strong compose primitives,
// older devices fall back to one-shots (at least 15 ms when there is no amplitude control).
@CapacitorPlugin(name = "IHaptic")
class HapticPlugin : Plugin() {
    private var vib: Vibrator? = null

    override fun load() {
        vib = if (Build.VERSION.SDK_INT >= 31) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
    }

    @PluginMethod
    fun play(call: PluginCall) {
        val kind = call.getString("kind", "select") ?: "select"
        val level = call.getString("level", "medium") ?: "medium"
        val on = call.getBoolean("on", true) == true
        try {
            if (Settings.System.getInt(context.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0) { call.resolve(); return }
            val lv = when (level) { "light" -> 0.51f; "strong" -> 1f; else -> 0.85f }
            if (level == "medium" && system(kind, on)) { call.resolve(); return }
            compose(kind, lv)
            call.resolve()
        } catch (e: Exception) { call.reject("haptic failed") }
    }

    private fun system(kind: String, on: Boolean): Boolean {
        val sdk = Build.VERSION.SDK_INT
        val c = when (kind) {
            "select" -> if (sdk >= 34) HapticFeedbackConstants.SEGMENT_TICK else HapticFeedbackConstants.CLOCK_TICK
            "slider" -> if (sdk >= 34) HapticFeedbackConstants.SEGMENT_FREQUENT_TICK else HapticFeedbackConstants.CLOCK_TICK
            "nav" -> HapticFeedbackConstants.KEYBOARD_TAP
            "button" -> HapticFeedbackConstants.VIRTUAL_KEY
            "toggle" -> if (sdk >= 34) (if (on) HapticFeedbackConstants.TOGGLE_ON else HapticFeedbackConstants.TOGGLE_OFF) else HapticFeedbackConstants.CONTEXT_CLICK
            "success" -> if (sdk >= 30) HapticFeedbackConstants.CONFIRM else -1
            "error" -> if (sdk >= 30) HapticFeedbackConstants.REJECT else -1
            else -> -1
        }
        if (c < 0) return false
        val v = activity.window.decorView
        activity.runOnUiThread { v.performHapticFeedback(c) }
        return true
    }

    private fun compose(kind: String, lv: Float) {
        val vb = vib ?: return
        if (!vb.hasVibrator()) return
        val sdk = Build.VERSION.SDK_INT
        var p1 = 0; var p2 = -1; var ms = 6; var amp = 40; var base = 0.5f; var twice = false
        if (sdk >= 30) {
            val tick = VibrationEffect.Composition.PRIMITIVE_TICK
            val click = VibrationEffect.Composition.PRIMITIVE_CLICK
            val thud = VibrationEffect.Composition.PRIMITIVE_THUD
            val low = if (sdk >= 31) VibrationEffect.Composition.PRIMITIVE_LOW_TICK else tick
            p1 = low
            when (kind) {
                "slider" -> { p1 = tick; base = 0.45f; ms = 8; amp = 70 }
                "nav" -> { p1 = low; base = 0.8f; ms = 7; amp = 55 }
                "toggle" -> { p1 = tick; base = 0.7f; ms = 8; amp = 90 }
                "button" -> { p1 = click; base = 0.4f; ms = 10; amp = 100 }
                "success" -> { p1 = click; base = 0.85f; ms = 20; amp = 200 }
                "warning" -> { p1 = thud; base = 1f; ms = 30; amp = 255 }
                "error" -> { p1 = tick; p2 = click; base = 1f; ms = 14; amp = 255; twice = true }
            }
            val sc = minOf(1f, base * lv)
            val ok = if (p2 >= 0) vb.areAllPrimitivesSupported(p1, p2) else vb.areAllPrimitivesSupported(p1)
            if (ok) {
                val c = VibrationEffect.startComposition()
                c.addPrimitive(p1, sc)
                if (p2 >= 0) c.addPrimitive(p2, sc)
                if (twice) { c.addPrimitive(p1, sc, 70); if (p2 >= 0) c.addPrimitive(p2, sc) }
                vb.vibrate(c.compose())
                return
            }
        } else {
            when (kind) {
                "slider" -> { ms = 8; amp = 70 }
                "nav" -> { ms = 7; amp = 55 }
                "toggle" -> { ms = 8; amp = 90 }
                "button" -> { ms = 10; amp = 100 }
                "success" -> { ms = 20; amp = 200 }
                "warning" -> { ms = 30; amp = 255 }
                "error" -> { ms = 14; amp = 255; twice = true }
            }
        }
        oneShot(vb, ms, maxOf(1, minOf(255, Math.round(amp * lv))), twice)
    }

    @Suppress("DEPRECATION")
    private fun oneShot(vb: Vibrator, ms: Int, amp: Int, twice: Boolean) {
        val ampCtl = Build.VERSION.SDK_INT >= 26 && vb.hasAmplitudeControl()
        val dur = if (ampCtl) ms else maxOf(ms, 15)
        if (Build.VERSION.SDK_INT >= 26) {
            val a = if (ampCtl) amp else VibrationEffect.DEFAULT_AMPLITUDE
            if (twice) {
                vb.vibrate(
                    if (ampCtl) VibrationEffect.createWaveform(longArrayOf(0, dur.toLong(), 70, dur.toLong()), intArrayOf(0, a, 0, a), -1)
                    else VibrationEffect.createWaveform(longArrayOf(0, dur.toLong(), 70, dur.toLong()), -1)
                )
            } else vb.vibrate(VibrationEffect.createOneShot(dur.toLong(), a))
        } else vb.vibrate(dur.toLong())
    }
}
