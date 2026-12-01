package com.synapse.memors

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(MemorsPlugin::class.java)
        registerPlugin(HapticPlugin::class.java)
        registerPlugin(BackPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
