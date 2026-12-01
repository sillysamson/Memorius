package com.synapse.memors

import androidx.activity.BackEventCompat
import androidx.activity.OnBackPressedCallback
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

// Predictive back (asset pack, ported to Kotlin): while a screen is open the web app turns this on and
// receives the swipe progress. With nothing open it stays off, so the system back-to-home preview plays.
@CapacitorPlugin(name = "PredictiveBack")
class BackPlugin : Plugin() {
    private lateinit var cb: OnBackPressedCallback

    override fun load() {
        cb = object : OnBackPressedCallback(false) {
            override fun handleOnBackStarted(backEvent: BackEventCompat) = emit("backStart", backEvent)
            override fun handleOnBackProgressed(backEvent: BackEventCompat) = emit("backProgress", backEvent)
            override fun handleOnBackCancelled() = notifyListeners("backCancel", JSObject())
            override fun handleOnBackPressed() = notifyListeners("backCommit", JSObject())
        }
        activity.onBackPressedDispatcher.addCallback(activity, cb)
    }

    private fun emit(name: String, e: BackEventCompat) {
        val o = JSObject()
        o.put("progress", e.progress.toDouble())
        o.put("edge", e.swipeEdge)
        notifyListeners(name, o)
    }

    @PluginMethod
    fun setActive(call: PluginCall) {
        val active = call.getBoolean("active", false) == true
        activity.runOnUiThread { cb.isEnabled = active; call.resolve() }
    }
}
